const cds = require('@sap/cds');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const express = require('express')

// Configure multer to use memory storage
const upload = multer({
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Import custom auth
const customAuth = require('./custom-auth');
const { StorageManager } = require('./common/storage-provider');

cds.on('bootstrap', app => {
  app.use(express.static(path.join(__dirname, '..', 'app')))
  // Mount custom authentication middleware on the upload/download REST endpoints
  // so that req.user is populated using our Basic Auth database resolution logic.
  app.use('/api', customAuth());
  
  // Custom API endpoint for handling multipart/form-data uploads
  app.post('/api/upload', upload.single('file'), async (req, res) => {
    // 1. Authentication check
    if (!req.user || req.user.id === 'anonymous') {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    
    // 2. Validate file presence
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'No file uploaded.' });
    }
    
    // 3. Validate body parameters
    const { requestId } = req.body;
    if (!requestId) {
      return res.status(400).json({ error: 'requestId is required.' });
    }
    
    try {
      // 4. File type and size validations
      const allowedExtensions = ['.pdf', '.png', '.jpeg', '.jpg', '.docx', '.doc'];
      const allowedMimeTypes = [
        'application/pdf',
        'image/png',
        'image/jpeg',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/msword'
      ];
      
      if (file.size === 0 || !file.buffer || file.buffer.length === 0) {
        return res.status(400).json({ error: 'Uploaded file is empty.' });
      }
      
      const ext = path.extname(file.originalname).toLowerCase();
      const mime = file.mimetype.toLowerCase();
      
      if (!allowedExtensions.includes(ext) && !allowedMimeTypes.includes(mime)) {
        return res.status(400).json({ error: 'Invalid file type. Allowed: PDF, PNG, JPEG, JPG, DOC, DOCX.' });
      }
      
      // Get DB context
      const tx = cds.tx();
      const { Document, DocumentRequest, Employee, AuditLog } = cds.entities('onboarding');
      
      // Retrieve the Document Request
      const docRequest = await tx.run(SELECT.one.from(DocumentRequest).where({ ID: requestId }));
      if (!docRequest) {
        return res.status(404).json({ error: 'Document request not found.' });
      }
      
      // Get the candidate profile based on req.user context
      let employee = await tx.run(SELECT.one.from(Employee).where({ userId: req.user.id }));
      if (!employee) {
        employee = await tx.run(SELECT.one.from(Employee).where({ employeeId: req.user.id }));
      }
      
      if (!employee) {
        return res.status(403).json({ error: 'No employee profile found for logged-in user.' });
      }
      
      // Authorization Check: Candidate must own the document request, or HR must be assigned
      if (req.user.is('CandidateRole')) {
        if (docRequest.employee_ID !== employee.ID) {
          return res.status(403).json({ error: 'Forbidden. You are not authorized to fulfill this request.' });
        }
      } else if (req.user.is('HRRole')) {
        // Find request owner candidate
        const candidate = await tx.run(SELECT.one.from(Employee).where({ ID: docRequest.employee_ID }));
        if (candidate && candidate.assignedHR_ID && candidate.assignedHR_ID !== employee.ID) {
          return res.status(403).json({ error: 'Forbidden. You are not the assigned HR representative for this candidate.' });
        }
      } else if (!req.user.is('AdminRole')) {
        return res.status(403).json({ error: 'Forbidden.' });
      }
      
      // Validate Duplicate uploads (Prevent file uploads with same name and size for this request)
      const existingDuplicate = await tx.run(
        SELECT.one.from(Document).where({
          documentRequest_ID: requestId,
          fileName: file.originalname,
          status: { '!=': 'Rejected' }
        })
      );
      if (existingDuplicate) {
        return res.status(400).json({ error: 'Duplicate upload. A file with this name has already been submitted for review.' });
      }
      
      // Determine versioning increment
      const prevVersionsCount = await tx.run(
        SELECT.from(Document)
          .columns({ func: 'count', args: [{ val: 1 }], as: 'count' })
          .where({ documentRequest_ID: requestId })
      );
      const nextVersion = Number(prevVersionsCount[0]?.count || 0) + 1;
      
      // Mark all previous versions as not latest
      await tx.run(
        UPDATE(Document)
          .set({ isLatest: false })
          .where({ documentRequest_ID: requestId })
      );
      
      const newDocId = cds.utils.uuid();
      
      // Write the binary file to disk via our abstracted storage manager
      const provider = StorageManager.getProvider();
      const storageRef = await provider.saveFile(newDocId, file.buffer, file.originalname, file.mimetype);
      
      // Save metadata to database
      await tx.run(
        INSERT.into(Document).entries({
          ID: newDocId,
          fileName: file.originalname,
          fileType: ext.slice(1) || 'bin',
          mimeType: file.mimetype,
          storagePath: storageRef,
          version: nextVersion,
          isLatest: true,
          fileSize: file.size,
          documentType_code: docRequest.documentType_code,
          employee_ID: docRequest.employee_ID,
          documentRequest_ID: requestId,
          status: 'UnderReview',
          uploadDate: new Date(),
          aiProcessed: false
        })
      );
      
      // Update Document Request linkage & status
      await tx.run(
        UPDATE(DocumentRequest)
          .set({ status: 'Fulfilled', documentId: newDocId, remarks: null })
          .where({ ID: requestId })
      );
      
      // Update Employee Onboarding Process Lifecyle Status
      const allRequests = await tx.run(SELECT.from(DocumentRequest).where({ employee_ID: docRequest.employee_ID }));
      const mandatoryRequests = allRequests.filter(r => r.isMandatory !== false);
      const hasPendingMandatory = mandatoryRequests.some(r => r.status === 'Pending');
      const hasRejectedMandatory = mandatoryRequests.some(r => r.status === 'Rejected' || r.status === 'CorrectionsRequested');
      
      let candidateStatus = 'Documents Submitted';
      if (hasRejectedMandatory) {
        candidateStatus = 'Corrections Requested';
      } else if (hasPendingMandatory) {
        candidateStatus = 'Documents Pending';
      } else {
        candidateStatus = 'Documents Submitted';
      }
      
      const candidateProfile = await tx.run(SELECT.one.from(Employee).where({ ID: docRequest.employee_ID }));
      if (candidateProfile && candidateProfile.status !== 'Active Employee' && candidateProfile.status !== 'Manager Assigned' && candidateProfile.status !== 'Active') {
        await tx.run(
          UPDATE(Employee)
            .set({ status: candidateStatus })
            .where({ ID: docRequest.employee_ID })
        );
      }
      
      // Insert Audit Trail
      await tx.run(
        INSERT.into(AuditLog).entries({
          action: nextVersion > 1 ? 'Re-uploaded' : 'Uploaded',
          entityName: 'Document',
          entityId: newDocId,
          changedBy: req.user.id,
          changedAt: new Date(),
          newValue: `Uploaded filename: ${file.originalname}, Version: ${nextVersion}`
        })
      );
      
      await tx.commit();
      
      return res.status(200).json({
        success: true,
        message: 'Document uploaded successfully.',
        documentId: newDocId,
        version: nextVersion
      });
      
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: err.message || 'Storage save transaction failed.' });
    }
  });

  // Custom API endpoint for handling binary file downloads and streaming previews
  app.get('/api/download/:id', async (req, res) => {
    // 1. Authentication check
    if (!req.user || req.user.id === 'anonymous') {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    
    const documentId = req.params.id;
    
    try {
      const tx = cds.tx();
      const { Document, Employee, AuditLog } = cds.entities('onboarding');
      
      // Find the document metadata record
      const document = await tx.run(SELECT.one.from(Document).where({ ID: documentId }));
      if (!document) {
        return res.status(404).json({ error: 'Document metadata not found.' });
      }
      
      // Resolve caller profile
      let callerEmp = await tx.run(SELECT.one.from(Employee).where({ userId: req.user.id }));
      if (!callerEmp) {
        callerEmp = await tx.run(SELECT.one.from(Employee).where({ employeeId: req.user.id }));
      }
      
      // Authorization Rules Check
      if (req.user.is('CandidateRole')) {
        if (callerEmp && document.employee_ID !== callerEmp.ID) {
          return res.status(403).json({ error: 'Forbidden. You do not own this document.' });
        }
      } else if (req.user.is('HRRole')) {
        const candidate = await tx.run(SELECT.one.from(Employee).where({ ID: document.employee_ID }));
        if (callerEmp && candidate && candidate.assignedHR_ID && candidate.assignedHR_ID !== callerEmp.ID) {
          return res.status(403).json({ error: 'Forbidden. You are not the assigned HR representative for this candidate.' });
        }
      } else if (!req.user.is('AdminRole')) {
        return res.status(403).json({ error: 'Forbidden. Document access restricted.' });
      }
      
      if (!document.storagePath) {
        return res.status(404).json({ error: 'File binary reference path is empty.' });
      }
      
      // Retrieve raw binary file via Storage manager
      const provider = StorageManager.getProvider();
      const buffer = await provider.getFile(documentId, document.storagePath);
      
      // Determine if inline preview is supported based on request query/mime
      const supportedPreviewMimes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
      const disposition = supportedPreviewMimes.includes(document.mimeType) ? 'inline' : 'attachment';
      
      // Log View / Download event to Audit Trail
      await tx.run(
        INSERT.into(AuditLog).entries({
          action: disposition === 'inline' ? 'Viewed' : 'Downloaded',
          entityName: 'Document',
          entityId: documentId,
          changedBy: req.user.id,
          changedAt: new Date()
        })
      );
      
      await tx.commit();
      
      // Stream response back to requester
      res.setHeader('Content-Type', document.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `${disposition}; filename="${document.fileName}"`);
      res.send(buffer);
      
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: err.message || 'Retrieval stream failure.' });
    }
  });
});

module.exports = cds.server;

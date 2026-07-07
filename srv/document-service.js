const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {
  const LOG = cds.log('document-service');

  /*
   * IMPORTANT:
   * Use real DB entities from db/schema.cds.
   * Do NOT use this.entities.Documents for DB operations.
   */
  const {
    Employee,
    Document,
    DocumentRequest,
    Notification,
    Approval,
    AIInsights
  } = cds.entities('onboarding');

  /* ------------------------------------------------------------------
   * Utility helpers
   * ------------------------------------------------------------------ */

  async function updateEmployeeStatus(tx, employeeId, status) {
    await tx.run(
      UPDATE(Employee)
        .set({ status })
        .where({ ID: employeeId })
    );
  }

  function readAttr(user, attrName) {
    const value = user?.attr?.[attrName];
    if (Array.isArray(value)) return value[0];
    return value;
  }

  function getCurrentUserInfo(req) {
    const user = req.user || {};
    const email = readAttr(user, 'email') || readAttr(user, 'mail') || user.id || '';
    const givenName = readAttr(user, 'given_name') || readAttr(user, 'firstName') || '';
    const familyName = readAttr(user, 'family_name') || readAttr(user, 'lastName') || '';
    const name = readAttr(user, 'name') || `${givenName} ${familyName}`.trim() || email || user.id || '';
    return { userId: user.id || email || '', name, email };
  }

  function hasRole(req, role) {
    return Boolean(req.user?.is(role));
  }

  function normalizeEmail(email) {
    return email ? String(email).trim().toLowerCase() : email;
  }

  function now() {
    return new Date();
  }

  function isResumeDocument(document) {
    const fileName = String(document.fileName || '').toLowerCase();
    const fileType = String(document.fileType || '').toLowerCase();
    const documentTypeCode = String(document.documentType_code || '').toLowerCase();
    return (
      fileName.includes('resume') ||
      fileType.includes('resume') ||
      documentTypeCode.includes('resume')
    );
  }

  async function getEmployeeForCurrentUser(req) {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);
    let employee = null;
    if (userInfo.userId) {
      employee = await tx.run(SELECT.one.from(Employee).where({ userId: userInfo.userId }));
    }
    if (!employee && userInfo.email) {
      employee = await tx.run(SELECT.one.from(Employee).where({ email: normalizeEmail(userInfo.email) }));
    }
    return employee;
  }

  async function getEmployeeById(tx, employeeId) {
    return tx.run(SELECT.one.from(Employee).where({ ID: employeeId }));
  }

  async function getDocumentById(tx, documentId) {
    return tx.run(SELECT.one.from(Document).where({ ID: documentId }));
  }

  async function getDocumentRequestById(tx, requestId) {
    return tx.run(SELECT.one.from(DocumentRequest).where({ ID: requestId }));
  }

  async function ensureDocumentExists(req, tx, documentId) {
    if (!documentId) return req.reject(400, 'documentId is required.');
    const document = await getDocumentById(tx, documentId);
    if (!document) return req.reject(404, 'Document not found.');
    return document;
  }

  async function ensureDocumentRequestExists(req, tx, requestId) {
    if (!requestId) return req.reject(400, 'requestId is required.');
    const docRequest = await getDocumentRequestById(tx, requestId);
    if (!docRequest) return req.reject(404, 'Document request not found.');
    return docRequest;
  }

  async function ensureCurrentUserCanReadDocument(req, document) {
    if (hasRole(req, 'HRRole')) return true;
    const employee = await getEmployeeForCurrentUser(req);
    if (!employee) return req.reject(403, 'No employee profile found for current user.');
    if (document.employee_ID !== employee.ID) return req.reject(403, 'You are not authorized to access this document.');
    return true;
  }

  async function updateOnboardingStatus(tx, employeeId) {
    const employee = await tx.run(SELECT.one.from(Employee).where({ ID: employeeId }));
    if (!employee) return;

    // Do not downgrade status from final stages
    if (employee.status === 'Active Employee' || employee.status === 'Manager Assigned') {
      return;
    }

    const requests = await tx.run(SELECT.from(DocumentRequest).where({ employee_ID: employeeId }));
    if (requests.length === 0) {
      if (!employee.status || employee.status === 'Draft') {
        await tx.run(UPDATE(Employee).set({ status: 'Created' }).where({ ID: employeeId }));
      }
      return;
    }

    const mandatoryRequests = requests.filter(r => r.isMandatory !== false);
    
    // Check if any mandatory request is Pending
    const hasPendingMandatory = mandatoryRequests.some(r => r.status === 'Pending');
    // Check if any mandatory request is Rejected or CorrectionsRequested
    const hasRejectedMandatory = mandatoryRequests.some(r => r.status === 'Rejected' || r.status === 'CorrectionsRequested');
    
    let newStatus = employee.status;

    if (hasRejectedMandatory) {
      newStatus = 'Corrections Requested';
    } else if (hasPendingMandatory) {
      newStatus = 'Documents Pending';
    } else {
      // All mandatory requests are fulfilled. Let's inspect the linked documents' status
      const docIds = mandatoryRequests.map(r => r.documentId).filter(Boolean);
      if (docIds.length > 0) {
        const docs = await tx.run(SELECT.from(Document).where({ ID: { in: docIds } }));
        const anyUnderReview = docs.some(d => d.status === 'UnderReview');
        const allVerified = docs.every(d => d.status === 'Verified' || d.status === 'Approved');

        if (anyUnderReview) {
          newStatus = 'Documents Under Review';
        } else if (allVerified) {
          newStatus = 'Approved';
        } else {
          newStatus = 'Documents Submitted';
        }
      } else {
        newStatus = 'Documents Submitted';
      }
    }

    // If candidate has a manager assigned, check if we should transition to Manager Assigned
    if (newStatus === 'Approved' && employee.manager_ID) {
      newStatus = 'Manager Assigned';
    }

    if (newStatus !== employee.status) {
      await tx.run(UPDATE(Employee).set({ status: newStatus }).where({ ID: employeeId }));
      LOG.info(`Employee ${employeeId} status transitioned to: ${newStatus}`);

      // Notification Trigger placeholder
      try {
        LOG.info(`Notification Trigger: Employee Status Changed to ${newStatus} for ${employeeId}`);
      } catch (e) {}
    }
  }

  function normalizeDocumentStatus(status) {
    const value = String(status || '').trim();
    const allowedStatuses = [
      'Uploaded',
      'UnderReview',
      'Verified',
      'Rejected',
      'ReuploadRequired',
      'ForwardedForApproval',
      'Approved',
      'ApprovalRejected'
    ];
    if (!allowedStatuses.includes(value)) return null;
    return value;
  }

  /**
   * Fire-and-forget notification helper.
   * Uses a system-level transaction so notification does not roll back
   * if the main request succeeds.
   */
  async function sendNotification(tx, recipientId, title, message, type, relatedEntity, relatedEntityId) {
    try {
      const activeTx = tx || cds.db;
      await activeTx.run(
        INSERT.into(Notification).entries({
          ID: cds.utils.uuid(),
          recipientId,
          title,
          message,
          type: type || 'Document',
          priority: 'High',
          status: 'Unread',
          relatedEntity: relatedEntity || 'Document',
          relatedEntityId: relatedEntityId || '',
          createdAt: now()
        })
      );
    } catch (err) {
      LOG.warn('Failed to send notification:', err.message);
    }
  }

  async function getActorDetails(req, tx) {
    try {
      const activeTx = tx || cds.db;
      const userId = req.user?.id || 'system';
      const actor = await activeTx.run(SELECT.one.from('onboarding.Employee').where({ userId }));
      if (actor) {
        return {
          name: `${actor.firstName || ''} ${actor.lastName || ''}`.trim(),
          role: actor.role || 'System'
        };
      }
      return {
        name: req.user?.attr?.name || userId,
        role: 'System'
      };
    } catch (e) {
      return {
        name: req.user?.id || 'System',
        role: 'System'
      };
    }
  }

  /**
   * Build a human-readable document request result object.
   */
  function buildRequestResult(docReq, employee, hrMap) {
    const requestedByName = hrMap && docReq.requestedBy ? hrMap[docReq.requestedBy] : docReq.requestedBy;
    return {
      ID: docReq.ID,
      employeeId: docReq.employee_ID,
      employeeName: employee ? `${employee.firstName || ''} ${employee.lastName || ''}`.trim() : '',
      documentType: docReq.documentType_code,
      documentName: docReq.documentName || docReq.documentType_code,
      description: docReq.description || '',
      isMandatory: docReq.isMandatory !== false, // default true
      requestReason: docReq.requestReason,
      dueDate: docReq.dueDate,
      remarks: docReq.remarks || '',
      status: docReq.status,
      requestedBy: requestedByName || 'HR',
      createdAt: docReq.createdAt,
      documentId: docReq.documentId || null
    };
  }

  async function resolveHRNames(tx, requests) {
    const hrMap = {};
    const uniqueUserIds = [...new Set(requests.map(r => r.requestedBy).filter(Boolean))];
    if (uniqueUserIds.length > 0) {
      const hrs = await tx.run(
        SELECT.from(Employee).where({ userId: uniqueUserIds })
      );
      hrs.forEach(h => {
        hrMap[h.userId] = `${h.firstName || ''} ${h.lastName || ''}`.trim();
      });
    }
    return hrMap;
  }

  /* ------------------------------------------------------------------
   * Entity CREATE defaults / validation
   * ------------------------------------------------------------------ */

  this.before('CREATE', 'Documents', async req => {
    const tx = cds.tx(req);
    const data = req.data;

    if (!data.fileName) return req.reject(400, 'fileName is required.');
    if (!data.mimeType) return req.reject(400, 'mimeType is required.');

    /*
     * Candidates MUST link their upload to a DocumentRequest.
     * HR can still create documents directly (e.g. for record keeping).
     */
    if (hasRole(req, 'CandidateRole') && !hasRole(req, 'HRRole')) {
      const employee = await getEmployeeForCurrentUser(req);
      if (!employee) return req.reject(403, 'No employee profile found for current user.');
      data.employee_ID = employee.ID;

      // Require a documentRequest_ID for all candidate uploads
      if (!data.documentRequest_ID) {
        return req.reject(400, 'Candidates must upload documents in response to an HR document request. Please use "Upload for this Request" from the Pending Requests panel.');
      }

      // Validate the request belongs to this candidate and is still pending
      const docRequest = await getDocumentRequestById(tx, data.documentRequest_ID);
      if (!docRequest) return req.reject(404, 'Document request not found.');
      if (docRequest.employee_ID !== employee.ID) return req.reject(403, 'This document request does not belong to you.');
      if (docRequest.status !== 'Pending') return req.reject(400, `Document request is already ${docRequest.status}.`);
    }

    if (!data.employee_ID) return req.reject(400, 'employee_ID is required.');

    const employee = await getEmployeeById(tx, data.employee_ID);
    if (!employee) return req.reject(404, 'Employee not found for document upload.');

    if (!data.status) data.status = 'UnderReview';
    if (!data.uploadDate) data.uploadDate = now();
    if (data.aiProcessed === undefined || data.aiProcessed === null) data.aiProcessed = false;

    if (data.status) {
      const normalizedStatus = normalizeDocumentStatus(data.status);
      if (!normalizedStatus) return req.reject(400, 'Invalid document status.');
      data.status = normalizedStatus;
    }

    if (!data.fileType && data.mimeType) {
      data.fileType = String(data.mimeType).split('/').pop();
    }
  });

  this.before('UPDATE', 'Documents', async req => {
    const data = req.data;
    if (data.status) {
      const normalizedStatus = normalizeDocumentStatus(data.status);
      if (!normalizedStatus) return req.reject(400, 'Invalid document status.');
      data.status = normalizedStatus;
    }
  });

  /* ------------------------------------------------------------------
   * Explicit READ handler — always reads from real DB entity
   * ------------------------------------------------------------------ */

  this.on('READ', 'Documents', async req => {
    const tx = cds.tx(req);
    const query = req.query.from(Document);

    if (req.data && req.data.ID) {
      const document = await tx.run(query);
      if (!document) return null;
      await ensureCurrentUserCanReadDocument(req, document);
      return document;
    }

    if (hasRole(req, 'HRRole')) return tx.run(query);

    const employee = await getEmployeeForCurrentUser(req);
    if (!employee) return [];

    query.where({ employee_ID: employee.ID });
    return tx.run(query);
  });

  this.before('READ', 'DocumentRequests', async req => {
    if (hasRole(req, 'HRRole')) return;

    // Candidates only see their own requests
    const employee = await getEmployeeForCurrentUser(req);
    if (!employee) {
      req.query.where({ employee_ID: 'none' });
      return;
    }

    req.query.where({ employee_ID: employee.ID });
  });

  this.after('READ', 'DocumentRequests', async (results, req) => {
    if (!results) return;
    const tx = cds.tx(req);
    const requests = Array.isArray(results) ? results : [results];

    const uniqueUserIds = [...new Set(requests.map(r => r.requestedBy).filter(Boolean))];
    if (uniqueUserIds.length > 0) {
      const hrs = await tx.run(
        SELECT.from(Employee).where({ userId: uniqueUserIds })
      );
      const hrMap = {};
      hrs.forEach(h => {
        hrMap[h.userId] = `${h.firstName || ''} ${h.lastName || ''}`.trim();
      });
      requests.forEach(r => {
        if (r.requestedBy && hrMap[r.requestedBy]) {
          r.requestedBy = hrMap[r.requestedBy];
        }
      });
    }
  });

  /* ------------------------------------------------------------------
   * MyDocuments()
   * ------------------------------------------------------------------ */

  this.on('MyDocuments', async req => {
    const tx = cds.tx(req);
    const employee = await getEmployeeForCurrentUser(req);
    if (!employee) return [];
    return tx.run(
      SELECT.from(Document).where({ employee_ID: employee.ID }).orderBy('uploadDate desc')
    );
  });

  /* ------------------------------------------------------------------
   * MyDocumentRequests() — candidate sees their pending HR requests
   * ------------------------------------------------------------------ */

  this.on('MyDocumentRequests', async req => {
    const tx = cds.tx(req);
    const employee = await getEmployeeForCurrentUser(req);
    if (!employee) return [];

    const requests = await tx.run(
      SELECT.from(DocumentRequest)
        .where({ employee_ID: employee.ID })
        .orderBy('createdAt desc')
    );

    const hrMap = await resolveHRNames(tx, requests);
    return requests.map(r => buildRequestResult(r, employee, hrMap));
  });

  /* ------------------------------------------------------------------
   * EmployeeDocuments(employeeId)
   * ------------------------------------------------------------------ */

  this.on('EmployeeDocuments', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;
    if (!employeeId) return req.reject(400, 'employeeId is required.');
    const employee = await getEmployeeById(tx, employeeId);
    if (!employee) return req.reject(404, 'Employee not found.');
    return tx.run(
      SELECT.from(Document).where({ employee_ID: employeeId }).orderBy('uploadDate desc')
    );
  });

  /* ------------------------------------------------------------------
   * EmployeeDocumentRequests(employeeId) — HR reads requests per candidate
   * ------------------------------------------------------------------ */

  this.on('EmployeeDocumentRequests', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;
    if (!employeeId) return req.reject(400, 'employeeId is required.');

    const employee = await getEmployeeById(tx, employeeId);
    if (!employee) return req.reject(404, 'Employee not found.');

    const requests = await tx.run(
      SELECT.from(DocumentRequest)
        .where({ employee_ID: employeeId })
        .orderBy('createdAt desc')
    );

    const hrMap = await resolveHRNames(tx, requests);
    return requests.map(r => buildRequestResult(r, employee, hrMap));
  });

  /* ------------------------------------------------------------------
   * requestDocument(employeeId, documentTypeCode, requestReason, dueDate)
   * HR creates a document request for a candidate and notifies them.
   * ------------------------------------------------------------------ */

  this.on('requestDocument', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);
    const { employeeId, documentTypeCode, documentName, description, isMandatory, dueDate, remarks } = req.data;

    if (!employeeId) return req.reject(400, 'employeeId is required.');
    if (!documentTypeCode) return req.reject(400, 'documentTypeCode is required.');

    const employee = await getEmployeeById(tx, employeeId);
    if (!employee) return req.reject(404, 'Candidate employee not found.');

    const requestId = cds.utils.uuid();

    await tx.run(
      INSERT.into(DocumentRequest).entries({
        ID: requestId,
        employee_ID: employeeId,
        requestedBy: userInfo.userId,
        documentType_code: documentTypeCode,
        documentName: documentName || documentTypeCode,
        description: description || null,
        isMandatory: isMandatory !== false, // default true
        dueDate: dueDate || null,
        remarks: remarks || null,
        status: 'Pending',
        createdAt: now()
      })
    );

    // Update candidate status to Documents Pending in the onboarding lifecycle
    if (employee.status === 'Created' || employee.status === 'Draft' || employee.status === 'Onboarding') {
      await updateEmployeeStatus(tx, employeeId, 'Documents Pending');
    }

    LOG.info(`Document request ${requestId} created by HR ${userInfo.userId} for employee ${employeeId}`);

    // Trigger future notification events hook
    try {
      LOG.info(`Notification Trigger: Document Requested - Employee: ${employeeId}, DocumentType: ${documentTypeCode}`);
    } catch (e) {}

    // Notify the candidate
    const actor = await getActorDetails(req, tx);
    const dueDateStr = dueDate ? ` Due by: ${new Date(dueDate).toLocaleDateString()}.` : '';
    await sendNotification(
      tx,
      employee.userId || employee.email,
      'Document Request from HR',
      `${actor.name} (${actor.role}) requested you to upload: ${documentName || documentTypeCode}.${dueDateStr}`,
      'Document',
      'DocumentRequest',
      requestId
    );

    return {
      success: true,
      message: `Document request sent to ${employee.firstName} ${employee.lastName}.`,
      ID: requestId
    };
  });

  /* ------------------------------------------------------------------
   * fulfillDocumentRequest(requestId, fileName, fileType, mimeType, content, documentTypeCode)
   * Candidate uploads a document to fulfil a specific HR request.
   * ------------------------------------------------------------------ */

  this.on('fulfillDocumentRequest', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);
    const { requestId, fileName, fileType, mimeType, content, documentTypeCode } = req.data;

    if (!requestId) return req.reject(400, 'requestId is required.');
    if (!fileName) return req.reject(400, 'fileName is required.');
    if (!mimeType) return req.reject(400, 'mimeType is required.');

    const docRequest = await ensureDocumentRequestExists(req, tx, requestId);

    // Check candidate owns this request
    const employee = await getEmployeeForCurrentUser(req);
    if (!employee) return req.reject(403, 'No employee profile found for current user.');
    if (docRequest.employee_ID !== employee.ID) return req.reject(403, 'This document request does not belong to you.');
    if (docRequest.status !== 'Pending' && docRequest.status !== 'CorrectionsRequested' && docRequest.status !== 'Rejected') {
      return req.reject(400, `Document request is already ${docRequest.status}.`);
    }

    const documentId = cds.utils.uuid();

    await tx.run(
      INSERT.into(Document).entries({
        ID: documentId,
        fileName,
        fileType: fileType || (mimeType ? String(mimeType).split('/').pop() : 'bin'),
        mimeType,
        content: content || null,
        documentType_code: documentTypeCode || docRequest.documentType_code,
        employee_ID: employee.ID,
        documentRequest_ID: requestId,
        status: 'UnderReview',
        uploadDate: now(),
        aiProcessed: false
      })
    );

    // Mark request as Fulfilled and link the document, clearing old remarks
    await tx.run(
      UPDATE(DocumentRequest)
        .set({ status: 'Fulfilled', documentId, remarks: null })
        .where({ ID: requestId })
    );

    // Update candidate status in the onboarding lifecycle
    await updateOnboardingStatus(tx, employee.ID);

    LOG.info(`Document request ${requestId} fulfilled by ${userInfo.userId} with document ${documentId}`);

    // Trigger future notification events hook
    try {
      LOG.info(`Notification Trigger: Document Uploaded - Employee: ${employee.ID}, DocumentRequest: ${requestId}, Document: ${documentId}`);
    } catch (e) {}

    // Notify HR (by role broadcast — all HRRole users)
    await sendNotification(
      tx,
      '',                // no specific user
      'Document Uploaded by Candidate',
      `${employee.firstName} ${employee.lastName} (Candidate) uploaded document "${fileName}".`,
      'Document',
      'Document',
      documentId
    );

    return {
      success: true,
      message: 'Document uploaded successfully and linked to the request.',
      ID: documentId
    };
  });

  /* ------------------------------------------------------------------
   * downloadDocument(documentId)
   * ------------------------------------------------------------------ */

  this.on('downloadDocument', async req => {
    const tx = cds.tx(req);
    const { documentId } = req.data;
    const document = await ensureDocumentExists(req, tx, documentId);
    await ensureCurrentUserCanReadDocument(req, document);
    return { fileName: document.fileName, mimeType: document.mimeType, content: document.content };
  });

  /* ------------------------------------------------------------------
   * previewDocument(documentId)
   * ------------------------------------------------------------------ */

  this.on('previewDocument', async req => {
    const tx = cds.tx(req);
    const { documentId } = req.data;
    const document = await ensureDocumentExists(req, tx, documentId);
    await ensureCurrentUserCanReadDocument(req, document);
    const previewUrl = `/odata/v4/document-service/Documents(${document.ID})`;
    return { fileName: document.fileName, mimeType: document.mimeType, previewUrl };
  });

  /* ------------------------------------------------------------------
   * verifyDocument(documentId, status, comments)
   * ------------------------------------------------------------------ */

  this.on('verifyDocument', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);
    const { documentId, status, comments } = req.data;

    const document = await ensureDocumentExists(req, tx, documentId);
    const normalizedStatus = normalizeDocumentStatus(status);

    if (!normalizedStatus) return req.reject(400, 'Invalid status. Use Verified, Rejected, or ReuploadRequired.');
    if (!['Verified', 'Rejected', 'ReuploadRequired', 'UnderReview'].includes(normalizedStatus)) {
      return req.reject(400, 'Invalid verification status. Use Verified, Rejected, UnderReview, or ReuploadRequired.');
    }

    await tx.run(
      UPDATE(Document)
        .set({ status: normalizedStatus, verifiedBy: userInfo.userId, verifiedAt: now(), verificationComments: comments || null })
        .where({ ID: document.ID })
    );

    // Update the linked DocumentRequest status
    if (document.documentRequest_ID) {
      if (normalizedStatus === 'Verified') {
        await tx.run(
          UPDATE(DocumentRequest)
            .set({ status: 'Fulfilled' })
            .where({ ID: document.documentRequest_ID })
        );
      } else if (normalizedStatus === 'Rejected' || normalizedStatus === 'ReuploadRequired') {
        await tx.run(
          UPDATE(DocumentRequest)
            .set({ status: 'CorrectionsRequested', remarks: comments || 'Document was rejected by HR. Please re-upload.', documentId: null })
            .where({ ID: document.documentRequest_ID })
        );
      }
    }

    // Evaluate and transition candidate onboarding status
    await updateOnboardingStatus(tx, document.employee_ID);

    LOG.info(`Document ${documentId} updated to ${normalizedStatus} by ${userInfo.userId}`);

    // Trigger future notification events hook
    try {
      if (normalizedStatus === 'Verified') {
        LOG.info(`Notification Trigger: Document Approved - Employee: ${document.employee_ID}, Document: ${documentId}`);
      } else if (normalizedStatus === 'Rejected' || normalizedStatus === 'ReuploadRequired') {
        LOG.info(`Notification Trigger: Document Rejected - Employee: ${document.employee_ID}, Document: ${documentId}`);
      }
    } catch (e) {}

    // Notify candidate of verification result
    const employee = await getEmployeeById(tx, document.employee_ID);
    if (employee && employee.userId) {
      const actor = await getActorDetails(req, tx);
      const msgMap = {
        Verified: `${actor.name} (${actor.role}) approved your onboarding document: "${document.fileName}".`,
        Rejected: `${actor.name} (${actor.role}) rejected your onboarding document: "${document.fileName}". Reason: ${comments || 'No reason provided.'}`,
        ReuploadRequired: `${actor.name} (${actor.role}) requested re-upload of document: "${document.fileName}". Reason: ${comments || 'No reason provided.'}`
      };
      if (msgMap[normalizedStatus]) {
        await sendNotification(
          tx,
          employee.userId,
          `Document ${normalizedStatus}`,
          msgMap[normalizedStatus],
          'Document',
          'Document',
          documentId
        );
      }
    }

    // Write into AuditLog
    const { AuditLog: AuditLogEntity } = cds.entities('onboarding');
    await tx.run(
      INSERT.into(AuditLogEntity).entries({
        action: normalizedStatus === 'Verified' ? 'Approved' : 'Rejected',
        entityName: 'Document',
        entityId: documentId,
        changedBy: userInfo.userId,
        changedAt: now(),
        newValue: `Status: ${normalizedStatus}. Comments: ${comments || 'None'}`
      })
    );

    return {
      success: true,
      message: `Document status updated to ${normalizedStatus}.`,
      ID: documentId
    };
  });

  /* ------------------------------------------------------------------
   * forwardDocumentForApproval(documentId, comments)
   * HR forwards a verified document to the candidate's assigned manager.
   * ------------------------------------------------------------------ */

  this.on('forwardDocumentForApproval', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);
    const { documentId, comments } = req.data;

    const document = await ensureDocumentExists(req, tx, documentId);

    if (document.status !== 'Verified') {
      return req.reject(400, 'Only Verified documents can be forwarded for approval.');
    }

    // Get the candidate employee
    const candidate = await getEmployeeById(tx, document.employee_ID);
    if (!candidate) return req.reject(404, 'Candidate employee not found.');

    // Get the candidate's assigned manager
    if (!candidate.manager_ID) {
      return req.reject(400, `Candidate ${candidate.firstName} ${candidate.lastName} does not have an assigned manager. Please assign a manager first.`);
    }

    const manager = await getEmployeeById(tx, candidate.manager_ID);
    if (!manager) return req.reject(404, 'Assigned manager not found.');

    // Get HR employee record (for requestedBy_ID on Approval)
    let hrEmployee = await getEmployeeForCurrentUser(req);

    // Create an Approval record of type DocumentApproval
    const approvalId = cds.utils.uuid();
    const approvalComments = comments
      ? `[${now().toISOString()}] ${userInfo.userId}: ${comments}`
      : `[${now().toISOString()}] ${userInfo.userId}: Document forwarded for review.`;

    await tx.run(
      INSERT.into(Approval).entries({
        ID: approvalId,
        approvalType: 'DocumentApproval',
        status: 'Pending',
        comments: approvalComments,
        requestedBy_ID: hrEmployee ? hrEmployee.ID : candidate.ID,
        approvedBy_ID: manager.ID,
        workflowId: documentId,   // link back to the document
        requestDate: now()
      })
    );

    // Update document status to ForwardedForApproval
    await tx.run(
      UPDATE(Document)
        .set({ status: 'ForwardedForApproval', verifiedBy: userInfo.userId, verifiedAt: now() })
        .where({ ID: documentId })
    );

    LOG.info(`Document ${documentId} forwarded for approval to manager ${manager.userId || manager.ID}`);

    // Notify the manager
    if (manager.userId) {
      const actor = await getActorDetails(req, tx);
      await sendNotification(
        tx,
        manager.userId,
        'Document Pending Your Approval',
        `${actor.name} (${actor.role}) forwarded document "${document.fileName}" from ${candidate.firstName} ${candidate.lastName} for your approval.`,
        'Approval',
        'Approval',
        approvalId
      );
    }

    // Write into AuditLog
    const { AuditLog: AuditLogEntity } = cds.entities('onboarding');
    await tx.run(
      INSERT.into(AuditLogEntity).entries({
        action: 'ForwardedForApproval',
        entityName: 'Document',
        entityId: documentId,
        changedBy: userInfo.userId,
        changedAt: now(),
        newValue: `Forwarded to manager ${manager.firstName} ${manager.lastName}`
      })
    );

    return {
      success: true,
      message: `Document forwarded to ${manager.firstName} ${manager.lastName} for approval.`,
      ID: approvalId
    };
  });

  /* ------------------------------------------------------------------
   * requestDocumentReupload(documentId, reason)
   * ------------------------------------------------------------------ */

  this.on('requestDocumentReupload', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);
    const { documentId, reason } = req.data;

    const document = await ensureDocumentExists(req, tx, documentId);

    await tx.run(
      UPDATE(Document)
        .set({ status: 'ReuploadRequired', verifiedBy: userInfo.userId, verifiedAt: now(), verificationComments: reason || 'Reupload requested.' })
        .where({ ID: document.ID })
    );

    // Notify candidate to re-upload
    const employee = await getEmployeeById(tx, document.employee_ID);
    if (employee && employee.userId) {
      const actor = await getActorDetails(req, tx);
      await sendNotification(
        tx,
        employee.userId,
        'Document Reupload Required',
        `${actor.name} (${actor.role}) requested re-upload of document: "${document.fileName}". Reason: ${reason || 'Please upload a corrected version.'}`,
        'Document',
        'Document',
        documentId
      );
    }

    // Write into AuditLog
    const { AuditLog: AuditLogEntity } = cds.entities('onboarding');
    await tx.run(
      INSERT.into(AuditLogEntity).entries({
        action: 'ReuploadRequired',
        entityName: 'Document',
        entityId: documentId,
        changedBy: userInfo.userId,
        changedAt: now(),
        newValue: `Reason: ${reason || 'None'}`
      })
    );

    return {
      success: true,
      message: reason ? `Document reupload requested. Reason: ${reason}` : 'Document reupload requested.',
      ID: documentId
    };
  });

  /* ------------------------------------------------------------------
   * cancelDocumentRequest(requestId, reason)
   * ------------------------------------------------------------------ */

  this.on('cancelDocumentRequest', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);
    const { requestId, reason } = req.data;

    const docRequest = await ensureDocumentRequestExists(req, tx, requestId);

    if (docRequest.status !== 'Pending') {
      return req.reject(400, `Cannot cancel a request that is already ${docRequest.status}.`);
    }

    await tx.run(
      UPDATE(DocumentRequest)
        .set({ status: 'Cancelled' })
        .where({ ID: requestId })
    );

    // Notify the candidate
    const employee = await getEmployeeById(tx, docRequest.employee_ID);
    if (employee && employee.userId) {
      const actor = await getActorDetails(req, tx);
      await sendNotification(
        tx,
        employee.userId,
        'Document Request Cancelled',
        `${actor.name} (${actor.role}) cancelled the request for: "${docRequest.documentType_code}". Reason: ${reason || 'No reason provided.'}`,
        'Document',
        'DocumentRequest',
        requestId
      );
    }

    LOG.info(`Document request ${requestId} cancelled by ${userInfo.userId}`);

    return {
      success: true,
      message: 'Document request cancelled.',
      ID: requestId
    };
  });

  /* ------------------------------------------------------------------
   * parseResume(documentId)
   * ------------------------------------------------------------------ */

  this.on('parseResume', async req => {
    const tx = cds.tx(req);
    const { documentId } = req.data;
    const document = await ensureDocumentExists(req, tx, documentId);
    if (!isResumeDocument(document)) return req.reject(400, 'Selected document does not appear to be a resume.');

    const employee = await getEmployeeById(tx, document.employee_ID);
    if (!employee) return req.reject(404, 'Employee linked to document not found.');

    const parsedResult = {
      employeeId: employee.ID,
      documentId: document.ID,
      candidateName: `${employee.firstName || ''} ${employee.lastName || ''}`.trim(),
      email: employee.email || '',
      phone: employee.phone || '',
      skills: JSON.stringify(['SAP CAP', 'SAPUI5', 'OData']),
      experienceYears: 0,
      summary: 'Resume parsing placeholder result. AI integration will replace this response later.',
      confidence: 75.00
    };

    await tx.run(UPDATE(Document).set({ aiProcessed: true, extractedData: JSON.stringify(parsedResult) }).where({ ID: document.ID }));

    if (AIInsights) {
      const existingInsight = await tx.run(SELECT.one.from(AIInsights).where({ employee_ID: employee.ID }));
      if (existingInsight) {
        await tx.run(UPDATE(AIInsights).set({ resumeSummary: parsedResult.summary, extractedSkills: parsedResult.skills, experienceYears: parsedResult.experienceYears, confidenceScore: parsedResult.confidence }).where({ ID: existingInsight.ID }));
      } else {
        await tx.run(INSERT.into(AIInsights).entries({ ID: cds.utils.uuid(), employee_ID: employee.ID, resumeSummary: parsedResult.summary, extractedSkills: parsedResult.skills, experienceYears: parsedResult.experienceYears, confidenceScore: parsedResult.confidence }));
      }
    }

    return parsedResult;
  });

  /* ------------------------------------------------------------------
   * classifyDocument(documentId)
   * ------------------------------------------------------------------ */

  this.on('classifyDocument', async req => {
    const tx = cds.tx(req);
    const { documentId } = req.data;
    const document = await ensureDocumentExists(req, tx, documentId);

    let classification = 'GENERAL_DOCUMENT';
    let documentType = document.documentType_code || '';
    const fileName = String(document.fileName || '').toLowerCase();

    if (fileName.includes('resume')) { classification = 'RESUME'; documentType = 'RESUME'; }
    else if (fileName.includes('id') || fileName.includes('aadhaar') || fileName.includes('pan')) { classification = 'ID_PROOF'; documentType = 'ID_PROOF'; }
    else if (fileName.includes('offer')) { classification = 'OFFER_LETTER'; documentType = 'OFFER_LETTER'; }
    else if (fileName.includes('education') || fileName.includes('degree')) { classification = 'EDUCATION_CERTIFICATE'; documentType = 'EDUCATION_CERTIFICATE'; }
    else if (fileName.includes('experience')) { classification = 'EXPERIENCE_LETTER'; documentType = 'EXPERIENCE_LETTER'; }

    await tx.run(UPDATE(Document).set({ classification, aiProcessed: true }).where({ ID: document.ID }));

    return { documentId: document.ID, documentType, classification, confidence: 80.00 };
  });
});
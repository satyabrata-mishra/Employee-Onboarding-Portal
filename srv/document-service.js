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
    AIInsights
  } = cds.entities('onboarding');

  function readAttr(user, attrName) {
    const value = user?.attr?.[attrName];

    if (Array.isArray(value)) {
      return value[0];
    }

    return value;
  }

  function getCurrentUserInfo(req) {
    const user = req.user || {};

    const email =
      readAttr(user, 'email') ||
      readAttr(user, 'mail') ||
      user.id ||
      '';

    const givenName =
      readAttr(user, 'given_name') ||
      readAttr(user, 'firstName') ||
      '';

    const familyName =
      readAttr(user, 'family_name') ||
      readAttr(user, 'lastName') ||
      '';

    const name =
      readAttr(user, 'name') ||
      `${givenName} ${familyName}`.trim() ||
      email ||
      user.id ||
      '';

    return {
      userId: user.id || email || '',
      name,
      email
    };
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
      employee = await tx.run(
        SELECT.one
          .from(Employee)
          .where({ userId: userInfo.userId })
      );
    }

    if (!employee && userInfo.email) {
      employee = await tx.run(
        SELECT.one
          .from(Employee)
          .where({ email: normalizeEmail(userInfo.email) })
      );
    }

    return employee;
  }

  async function getEmployeeById(tx, employeeId) {
    return tx.run(
      SELECT.one
        .from(Employee)
        .where({ ID: employeeId })
    );
  }

  async function getDocumentById(tx, documentId) {
    return tx.run(
      SELECT.one
        .from(Document)
        .where({ ID: documentId })
    );
  }

  async function ensureDocumentExists(req, tx, documentId) {
    if (!documentId) {
      return req.reject(400, 'documentId is required.');
    }

    const document = await getDocumentById(tx, documentId);

    if (!document) {
      return req.reject(404, 'Document not found.');
    }

    return document;
  }

  async function ensureCurrentUserCanReadDocument(req, document) {
    if (hasRole(req, 'HRRole')) {
      return true;
    }

    const employee = await getEmployeeForCurrentUser(req);

    if (!employee) {
      return req.reject(403, 'No employee profile found for current user.');
    }

    if (document.employee_ID !== employee.ID) {
      return req.reject(403, 'You are not authorized to access this document.');
    }

    return true;
  }

  function normalizeDocumentStatus(status) {
    const value = String(status || '').trim();

    const allowedStatuses = [
      'Uploaded',
      'UnderReview',
      'Verified',
      'Rejected',
      'ReuploadRequired'
    ];

    if (!allowedStatuses.includes(value)) {
      return null;
    }

    return value;
  }

  /*
   * ------------------------------------------------------------------
   * Entity CREATE defaults/validation
   * ------------------------------------------------------------------
   */

  this.before('CREATE', 'Documents', async req => {
    const tx = cds.tx(req);
    const data = req.data;

    if (!data.fileName) {
      return req.reject(400, 'fileName is required.');
    }

    if (!data.mimeType) {
      return req.reject(400, 'mimeType is required.');
    }

    /*
     * Candidate uploads should automatically attach to current user's employee record.
     * HR can pass employee_ID explicitly.
     */
    if (hasRole(req, 'CandidateRole') && !hasRole(req, 'HRRole')) {
      const employee = await getEmployeeForCurrentUser(req);

      if (!employee) {
        return req.reject(403, 'No employee profile found for current user.');
      }

      data.employee_ID = employee.ID;
    }

    if (!data.employee_ID) {
      return req.reject(400, 'employee_ID is required.');
    }

    const employee = await getEmployeeById(tx, data.employee_ID);

    if (!employee) {
      return req.reject(404, 'Employee not found for document upload.');
    }

    if (!data.status) {
      data.status = 'Uploaded';
    }

    if (!data.uploadDate) {
      data.uploadDate = now();
    }

    if (data.aiProcessed === undefined || data.aiProcessed === null) {
      data.aiProcessed = false;
    }

    if (data.status) {
      const normalizedStatus = normalizeDocumentStatus(data.status);

      if (!normalizedStatus) {
        return req.reject(
          400,
          'Invalid document status. Allowed values: Uploaded, UnderReview, Verified, Rejected, ReuploadRequired.'
        );
      }

      data.status = normalizedStatus;
    }

    /*
     * Optional fallback:
     * If fileType is not passed, derive from mimeType.
     */
    if (!data.fileType && data.mimeType) {
      data.fileType = String(data.mimeType).split('/').pop();
    }
  });

  this.before('UPDATE', 'Documents', async req => {
    const data = req.data;

    if (data.status) {
      const normalizedStatus = normalizeDocumentStatus(data.status);

      if (!normalizedStatus) {
        return req.reject(
          400,
          'Invalid document status. Allowed values: Uploaded, UnderReview, Verified, Rejected, ReuploadRequired.'
        );
      }

      data.status = normalizedStatus;
    }
  });

  /*
   * ------------------------------------------------------------------
   * Explicit READ handler
   * ------------------------------------------------------------------
   * Prevents CAP/HANA from querying DOCUMENTSERVICE_DOCUMENTS.
   * Always reads from real DB entity onboarding.Document.
   */

  this.on('READ', 'Documents', async req => {
    const tx = cds.tx(req);

    if (req.data && req.data.ID) {
      const document = await tx.run(
        SELECT.one
          .from(Document)
          .where({ ID: req.data.ID })
      );

      if (!document) {
        return null;
      }

      await ensureCurrentUserCanReadDocument(req, document);
      return document;
    }

    if (hasRole(req, 'HRRole')) {
      return tx.run(
        SELECT
          .from(Document)
          .orderBy('uploadDate desc')
      );
    }

    const employee = await getEmployeeForCurrentUser(req);

    if (!employee) {
      return [];
    }

    return tx.run(
      SELECT
        .from(Document)
        .where({ employee_ID: employee.ID })
        .orderBy('uploadDate desc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * MyDocuments()
   * ------------------------------------------------------------------
   */

  this.on('MyDocuments', async req => {
    const tx = cds.tx(req);

    const employee = await getEmployeeForCurrentUser(req);

    if (!employee) {
      return [];
    }

    return tx.run(
      SELECT
        .from(Document)
        .where({ employee_ID: employee.ID })
        .orderBy('uploadDate desc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * EmployeeDocuments(employeeId)
   * ------------------------------------------------------------------
   */

  this.on('EmployeeDocuments', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    const employee = await getEmployeeById(tx, employeeId);

    if (!employee) {
      return req.reject(404, 'Employee not found.');
    }

    return tx.run(
      SELECT
        .from(Document)
        .where({ employee_ID: employeeId })
        .orderBy('uploadDate desc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * downloadDocument(documentId)
   * ------------------------------------------------------------------
   */

  this.on('downloadDocument', async req => {
    const tx = cds.tx(req);
    const { documentId } = req.data;

    const document = await ensureDocumentExists(req, tx, documentId);

    await ensureCurrentUserCanReadDocument(req, document);

    return {
      fileName: document.fileName,
      mimeType: document.mimeType,
      content: document.content
    };
  });

  /*
   * ------------------------------------------------------------------
   * previewDocument(documentId)
   * ------------------------------------------------------------------
   */

  this.on('previewDocument', async req => {
    const tx = cds.tx(req);
    const { documentId } = req.data;

    const document = await ensureDocumentExists(req, tx, documentId);

    await ensureCurrentUserCanReadDocument(req, document);

    /*
     * This is a simple placeholder URL.
     * Later, with media stream support, this can point to $value.
     */
    const previewUrl = `/odata/v4/document-service/Documents(${document.ID})`;

    return {
      fileName: document.fileName,
      mimeType: document.mimeType,
      previewUrl
    };
  });

  /*
   * ------------------------------------------------------------------
   * verifyDocument(documentId, status, comments)
   * ------------------------------------------------------------------
   */

  this.on('verifyDocument', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    const {
      documentId,
      status,
      comments
    } = req.data;

    const document = await ensureDocumentExists(req, tx, documentId);

    const normalizedStatus = normalizeDocumentStatus(status);

    if (!normalizedStatus) {
      return req.reject(
        400,
        'Invalid status. Use Verified, Rejected, or ReuploadRequired.'
      );
    }

    if (!['Verified', 'Rejected', 'ReuploadRequired', 'UnderReview'].includes(normalizedStatus)) {
      return req.reject(
        400,
        'Invalid verification status. Use Verified, Rejected, UnderReview, or ReuploadRequired.'
      );
    }

    await tx.run(
      UPDATE(Document)
        .set({
          status: normalizedStatus,
          verifiedBy: userInfo.userId,
          verifiedAt: now(),
          verificationComments: comments || null
        })
        .where({ ID: document.ID })
    );

    LOG.info(`Document ${documentId} updated to ${normalizedStatus} by ${userInfo.userId}`);

    return {
      success: true,
      message: `Document status updated to ${normalizedStatus}.`,
      ID: documentId
    };
  });

  /*
   * ------------------------------------------------------------------
   * requestDocumentReupload(documentId, reason)
   * ------------------------------------------------------------------
   */

  this.on('requestDocumentReupload', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    const {
      documentId,
      reason
    } = req.data;

    const document = await ensureDocumentExists(req, tx, documentId);

    await tx.run(
      UPDATE(Document)
        .set({
          status: 'ReuploadRequired',
          verifiedBy: userInfo.userId,
          verifiedAt: now(),
          verificationComments: reason || 'Reupload requested.'
        })
        .where({ ID: document.ID })
    );

    return {
      success: true,
      message: reason
        ? `Document reupload requested. Reason: ${reason}`
        : 'Document reupload requested.',
      ID: documentId
    };
  });

  /*
   * ------------------------------------------------------------------
   * parseResume(documentId)
   * ------------------------------------------------------------------
   * Placeholder implementation.
   * Later this can integrate with SAP Document Information Extraction / AI.
   */

  this.on('parseResume', async req => {
    const tx = cds.tx(req);
    const { documentId } = req.data;

    const document = await ensureDocumentExists(req, tx, documentId);

    if (!isResumeDocument(document)) {
      return req.reject(400, 'Selected document does not appear to be a resume.');
    }

    const employee = await getEmployeeById(tx, document.employee_ID);

    if (!employee) {
      return req.reject(404, 'Employee linked to document not found.');
    }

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

    await tx.run(
      UPDATE(Document)
        .set({
          aiProcessed: true,
          extractedData: JSON.stringify(parsedResult)
        })
        .where({ ID: document.ID })
    );

    if (AIInsights) {
      const existingInsight = await tx.run(
        SELECT.one
          .from(AIInsights)
          .where({ employee_ID: employee.ID })
      );

      if (existingInsight) {
        await tx.run(
          UPDATE(AIInsights)
            .set({
              resumeSummary: parsedResult.summary,
              extractedSkills: parsedResult.skills,
              experienceYears: parsedResult.experienceYears,
              confidenceScore: parsedResult.confidence
            })
            .where({ ID: existingInsight.ID })
        );
      } else {
        await tx.run(
          INSERT.into(AIInsights).entries({
            ID: cds.utils.uuid(),
            employee_ID: employee.ID,
            resumeSummary: parsedResult.summary,
            extractedSkills: parsedResult.skills,
            experienceYears: parsedResult.experienceYears,
            confidenceScore: parsedResult.confidence
          })
        );
      }
    }

    return parsedResult;
  });

  /*
   * ------------------------------------------------------------------
   * classifyDocument(documentId)
   * ------------------------------------------------------------------
   * Placeholder implementation.
   */

  this.on('classifyDocument', async req => {
    const tx = cds.tx(req);
    const { documentId } = req.data;

    const document = await ensureDocumentExists(req, tx, documentId);

    let classification = 'GENERAL_DOCUMENT';
    let documentType = document.documentType_code || '';

    const fileName = String(document.fileName || '').toLowerCase();

    if (fileName.includes('resume')) {
      classification = 'RESUME';
      documentType = 'RESUME';
    } else if (fileName.includes('id') || fileName.includes('aadhaar') || fileName.includes('pan')) {
      classification = 'ID_PROOF';
      documentType = 'ID_PROOF';
    } else if (fileName.includes('offer')) {
      classification = 'OFFER_LETTER';
      documentType = 'OFFER_LETTER';
    } else if (fileName.includes('education') || fileName.includes('degree')) {
      classification = 'EDUCATION_CERTIFICATE';
      documentType = 'EDUCATION_CERTIFICATE';
    } else if (fileName.includes('experience')) {
      classification = 'EXPERIENCE_LETTER';
      documentType = 'EXPERIENCE_LETTER';
    }

    await tx.run(
      UPDATE(Document)
        .set({
          classification,
          aiProcessed: true
        })
        .where({ ID: document.ID })
    );

    return {
      documentId: document.ID,
      documentType,
      classification,
      confidence: 80.00
    };
  });
}); 
const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {
  const LOG = cds.log('ai-service');

  /*
   * IMPORTANT:
   * Use real DB entities from db/schema.cds.
   * Do NOT use this.entities.AIInsights for DB operations because that is a service projection.
   */
  const {
    Employee,
    Document,
    AIInsights,
    OnboardingProcess,
    Task,
    AssetAllocation
  } = cds.entities('onboarding');

  /*
   * ------------------------------------------------------------------
   * Utility helpers
   * ------------------------------------------------------------------
   */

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

  function safeString(value) {
    if (value === undefined || value === null) {
      return '';
    }

    return String(value).trim();
  }

  function safeJsonParse(value, fallback) {
    if (!value) {
      return fallback;
    }

    try {
      return JSON.parse(value);
    } catch (error) {
      return fallback;
    }
  }

  function unique(values) {
    return [...new Set(values.filter(Boolean))];
  }

  function normalizeSkill(skill) {
    return String(skill || '').trim().toLowerCase();
  }

  function getDefaultSkillsForRole(roleName) {
    const role = String(roleName || '').trim().toLowerCase();

    if (role.includes('sap') || role.includes('cap')) {
      return ['SAP CAP', 'OData', 'SAPUI5', 'JavaScript', 'Node.js'];
    }

    if (role.includes('ui') || role.includes('frontend') || role.includes('fiori')) {
      return ['SAPUI5', 'Fiori Elements', 'JavaScript', 'OData'];
    }

    if (role.includes('backend')) {
      return ['Node.js', 'SAP CAP', 'OData', 'SQL'];
    }

    if (role.includes('manager')) {
      return ['Stakeholder Management', 'Approval Management', 'Planning'];
    }

    if (role.includes('consultant')) {
      return ['SAP', 'Business Process', 'Requirement Analysis', 'Documentation'];
    }

    return ['Communication', 'Problem Solving', 'Documentation'];
  }

  function inferSkillsFromEmployeeAndDocument(employee, document) {
    const fileName = String(document?.fileName || '').toLowerCase();
    const role = String(employee?.role || '').toLowerCase();

    const skills = [];

    if (fileName.includes('sap') || role.includes('sap')) {
      skills.push('SAP');
    }

    if (fileName.includes('cap')) {
      skills.push('SAP CAP');
    }

    if (fileName.includes('ui5') || fileName.includes('fiori')) {
      skills.push('SAPUI5');
      skills.push('Fiori Elements');
    }

    if (fileName.includes('node')) {
      skills.push('Node.js');
    }

    if (fileName.includes('odata')) {
      skills.push('OData');
    }

    if (skills.length === 0) {
      skills.push('SAP CAP', 'SAPUI5', 'OData');
    }

    return unique(skills);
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

  async function ensureEmployeeExists(req, tx, employeeId) {
    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    const employee = await getEmployeeById(tx, employeeId);

    if (!employee) {
      return req.reject(404, 'Employee not found.');
    }

    return employee;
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

  async function getAIInsightByEmployeeId(tx, employeeId) {
    return tx.run(
      SELECT.one
        .from(AIInsights)
        .where({ employee_ID: employeeId })
    );
  }

  async function upsertAIInsight(tx, employeeId, payload) {
    const existing = await getAIInsightByEmployeeId(tx, employeeId);

    if (existing) {
      await tx.run(
        UPDATE(AIInsights)
          .set({
            resumeSummary: payload.resumeSummary,
            extractedSkills: payload.extractedSkills,
            experienceYears: payload.experienceYears,
            confidenceScore: payload.confidenceScore
          })
          .where({ ID: existing.ID })
      );

      return existing.ID;
    }

    const insightId = cds.utils.uuid();

    await tx.run(
      INSERT.into(AIInsights).entries({
        ID: insightId,
        employee_ID: employeeId,
        resumeSummary: payload.resumeSummary,
        extractedSkills: payload.extractedSkills,
        experienceYears: payload.experienceYears,
        confidenceScore: payload.confidenceScore
      })
    );

    return insightId;
  }

  async function ensureCandidateCanAccessEmployee(req, employeeId) {
    if (!hasRole(req, 'CandidateRole')) {
      return true;
    }

    const currentEmployee = await getEmployeeForCurrentUser(req);

    if (!currentEmployee || currentEmployee.ID !== employeeId) {
      return req.reject(403, 'You can only access AI data for your own profile.');
    }

    return true;
  }

  /*
   * ------------------------------------------------------------------
   * Explicit READ handler for AIInsights
   * ------------------------------------------------------------------
   *
   * Prevents CAP/HANA from querying:
   * AISERVICE_AIINSIGHTS
   *
   * Always reads real DB entity:
   * onboarding.AIInsights
   */

  this.on('READ', 'AIInsights', async req => {
    const tx = cds.tx(req);

    if (req.data && req.data.ID) {
      return tx.run(
        SELECT.one
          .from(AIInsights)
          .where({ ID: req.data.ID })
      );
    }

    return tx.run(
      SELECT
        .from(AIInsights)
        .orderBy('modifiedAt desc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * extractResumeData(employeeId, documentId)
   * ------------------------------------------------------------------
   *
   * Placeholder logic:
   * - Reads employee and document
   * - Infers skills from document file name / defaults
   * - Stores result into AIInsights
   * - Updates Document.aiProcessed and Document.extractedData
   */

  this.on('extractResumeData', async req => {
    const tx = cds.tx(req);

    const {
      employeeId,
      documentId
    } = req.data;

    const employee = await ensureEmployeeExists(req, tx, employeeId);
    const document = await ensureDocumentExists(req, tx, documentId);

    if (document.employee_ID !== employee.ID) {
      return req.reject(400, 'Document does not belong to the given employee.');
    }

    const skills = inferSkillsFromEmployeeAndDocument(employee, document);
    const candidateName = `${employee.firstName || ''} ${employee.lastName || ''}`.trim();

    const summary = `${candidateName || 'Candidate'} has uploaded ${document.fileName || 'a resume document'}. Placeholder extraction identified skills: ${skills.join(', ')}.`;

    const parsedResult = {
      employeeId: employee.ID,
      documentId: document.ID,
      candidateName,
      email: employee.email || '',
      phone: employee.phone || '',
      skills: JSON.stringify(skills),
      experienceYears: 0,
      summary,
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

    await upsertAIInsight(tx, employee.ID, {
      resumeSummary: summary,
      extractedSkills: JSON.stringify(skills),
      experienceYears: parsedResult.experienceYears,
      confidenceScore: parsedResult.confidence
    });

    LOG.info(`Resume data extracted for employee ${employee.ID}`);

    return parsedResult;
  });

  /*
   * ------------------------------------------------------------------
   * AIInsightsForEmployee(employeeId)
   * ------------------------------------------------------------------
   */

  this.on('AIInsightsForEmployee', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;

    await ensureEmployeeExists(req, tx, employeeId);

    const insight = await getAIInsightByEmployeeId(tx, employeeId);

    if (!insight) {
      return null;
    }

    return insight;
  });

  /*
   * ------------------------------------------------------------------
   * generateOnboardingSummary(employeeId)
   * ------------------------------------------------------------------
   */

  this.on('generateOnboardingSummary', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;

    const employee = await ensureEmployeeExists(req, tx, employeeId);

    const onboarding = OnboardingProcess
      ? await tx.run(
          SELECT.one
            .from(OnboardingProcess)
            .where({ employee_ID: employeeId })
            .orderBy('createdAt desc')
        )
      : null;

    const pendingTasks = Task
      ? await tx.run(
          SELECT
            .from(Task)
            .columns('ID')
            .where({
              assignedTo_ID: employeeId,
              status: 'Pending'
            })
        )
      : [];

    const insight = await getAIInsightByEmployeeId(tx, employeeId);

    const employeeName = `${employee.firstName || ''} ${employee.lastName || ''}`.trim();

    const summaryParts = [];

    summaryParts.push(`${employeeName || 'Employee'} is currently in status "${employee.status || 'Unknown'}".`);

    if (onboarding) {
      summaryParts.push(`Onboarding status is "${onboarding.status || 'Unknown'}" with ${onboarding.progress || 0}% progress.`);
    } else {
      summaryParts.push('No onboarding process has been started yet.');
    }

    summaryParts.push(`There are ${pendingTasks.length} pending task(s).`);

    if (insight?.resumeSummary) {
      summaryParts.push(`Resume insight: ${insight.resumeSummary}`);
    } else {
      summaryParts.push('No resume AI insight is available yet.');
    }

    return {
      employeeId,
      summary: summaryParts.join(' ')
    };
  });

  /*
   * ------------------------------------------------------------------
   * suggestAssetPackage(employeeId)
   * ------------------------------------------------------------------
   */

  this.on('suggestAssetPackage', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;

    const employee = await ensureEmployeeExists(req, tx, employeeId);

    const roleText = `${employee.role || ''}`.toLowerCase();
    const designationCode = String(employee.designation_code || '').toLowerCase();

    let packageItems = [];
    let reason = '';

    if (
      roleText.includes('developer') ||
      designationCode.includes('developer') ||
      designationCode.includes('architect')
    ) {
      packageItems = ['Laptop', 'Monitor', 'Keyboard', 'Mouse', 'ID Card', 'Access Card'];
      reason = 'Technical roles generally need a development workstation setup.';
    } else if (
      roleText.includes('manager') ||
      designationCode.includes('manager')
    ) {
      packageItems = ['Laptop', 'Mobile Phone', 'ID Card', 'Access Card'];
      reason = 'Manager roles generally need mobility and approval access.';
    } else if (
      roleText.includes('candidate')
    ) {
      packageItems = ['Laptop', 'ID Card', 'Access Card'];
      reason = 'Default onboarding package for new candidates.';
    } else {
      packageItems = ['Laptop', 'ID Card', 'Access Card'];
      reason = 'Default employee asset package.';
    }

    const existingAllocations = AssetAllocation
      ? await tx.run(
          SELECT
            .from(AssetAllocation)
            .columns('ID')
            .where({
              employee_ID: employeeId,
              status: 'Allocated'
            })
        )
      : [];

    if (existingAllocations.length > 0) {
      reason += ` Employee already has ${existingAllocations.length} allocated asset record(s).`;
    }

    return {
      employeeId,
      suggestedPackage: JSON.stringify(packageItems),
      reason
    };
  });

  /*
   * ------------------------------------------------------------------
   * detectMissingDocuments(employeeId)
   * ------------------------------------------------------------------
   */

  this.on('detectMissingDocuments', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;

    await ensureEmployeeExists(req, tx, employeeId);
    await ensureCandidateCanAccessEmployee(req, employeeId);

    const mandatoryDocuments = [
      'RESUME',
      'ID_PROOF',
      'OFFER_LETTER'
    ];

    const uploadedDocuments = await tx.run(
      SELECT
        .from(Document)
        .columns('documentType_code', 'status')
        .where({ employee_ID: employeeId })
    );

    const uploadedTypes = uploadedDocuments
      .filter(doc => doc.status !== 'Rejected')
      .map(doc => doc.documentType_code);

    const missingDocuments = mandatoryDocuments.filter(
      mandatory => !uploadedTypes.includes(mandatory)
    );

    return {
      employeeId,
      missingDocuments: JSON.stringify(missingDocuments),
      completed: missingDocuments.length === 0
    };
  });

  /*
   * ------------------------------------------------------------------
   * validateResumeAgainstRole(employeeId, roleName)
   * ------------------------------------------------------------------
   */

  this.on('validateResumeAgainstRole', async req => {
    const tx = cds.tx(req);

    const {
      employeeId,
      roleName
    } = req.data;

    if (!roleName || !String(roleName).trim()) {
      return req.reject(400, 'roleName is required.');
    }

    await ensureEmployeeExists(req, tx, employeeId);

    const insight = await getAIInsightByEmployeeId(tx, employeeId);

    const extractedSkills = safeJsonParse(insight?.extractedSkills, []);
    const requiredSkills = getDefaultSkillsForRole(roleName);

    const normalizedExtracted = extractedSkills.map(normalizeSkill);
    const normalizedRequired = requiredSkills.map(normalizeSkill);

    const matchedSkills = requiredSkills.filter(skill =>
      normalizedExtracted.includes(normalizeSkill(skill))
    );

    const missingSkills = requiredSkills.filter(skill =>
      !normalizedExtracted.includes(normalizeSkill(skill))
    );

    const matchScore = requiredSkills.length === 0
      ? 0
      : Number(((matchedSkills.length / requiredSkills.length) * 100).toFixed(2));

    let recommendation = '';

    if (matchScore >= 80) {
      recommendation = 'Strong match for the role.';
    } else if (matchScore >= 50) {
      recommendation = 'Partial match. Review missing skills before final decision.';
    } else {
      recommendation = 'Low match. Additional screening or training may be required.';
    }

    return {
      employeeId,
      roleName,
      matchScore,
      matchedSkills: JSON.stringify(matchedSkills),
      missingSkills: JSON.stringify(missingSkills),
      recommendation
    };
  });

  /*
   * ------------------------------------------------------------------
   * askAI(question)
   * ------------------------------------------------------------------
   *
   * Rule-based placeholder for natural language questions.
   */

  this.on('askAI', async req => {
    const tx = cds.tx(req);
    const { question } = req.data;

    const q = safeString(question).toLowerCase();

    if (!q) {
      return req.reject(400, 'question is required.');
    }

    let answer = '';

    if (q.includes('pending') && q.includes('approval')) {
      const approvals = await tx.run(
        SELECT
          .from(cds.entities('onboarding').Approval)
          .columns('ID')
          .where({ status: 'Pending' })
      );

      answer = `There are ${approvals.length} pending approval request(s).`;
    } else if (q.includes('available') && q.includes('asset')) {
      const assets = await tx.run(
        SELECT
          .from(cds.entities('onboarding').Asset)
          .columns('ID')
          .where({ status: 'Available' })
      );

      answer = `There are ${assets.length} available asset(s).`;
    } else if (q.includes('pending') && q.includes('document')) {
      const documents = await tx.run(
        SELECT
          .from(Document)
          .columns('ID')
          .where([
            { ref: ['status'] },
            'in',
            {
              list: [
                { val: 'Uploaded' },
                { val: 'UnderReview' },
                { val: 'ReuploadRequired' }
              ]
            }
          ])
      );

      answer = `There are ${documents.length} document(s) pending verification or action.`;
    } else if (q.includes('onboarding')) {
      const onboardingItems = await tx.run(
        SELECT
          .from(OnboardingProcess)
          .columns('ID')
          .where([
            { ref: ['status'] },
            'in',
            {
              list: [
                { val: 'Initiated' },
                { val: 'InProgress' }
              ]
            }
          ])
      );

      answer = `There are ${onboardingItems.length} onboarding process(es) currently in progress.`;
    } else {
      answer = 'This is a placeholder AI response. Later, this can be connected to SAP Generative AI Hub or Joule-style natural language processing.';
    }

    return {
      question,
      answer
    };
  });

  LOG.info('AIService initialized successfully.');
});
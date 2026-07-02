const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {
  const LOG = cds.log('audit-log-service');

  /*
   * IMPORTANT:
   * Use real DB entities from db/schema.cds.
   * Do NOT use this.entities.AuditLogs for DB operations because that is a service projection.
   */
  const {
    AuditLog,
    Employee,
    OnboardingProcess,
    Task,
    Document,
    Approval,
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

  function isBlank(value) {
    return value === undefined || value === null || String(value).trim() === '';
  }

  function normalizeString(value) {
    if (value === undefined || value === null) {
      return '';
    }

    return String(value).trim();
  }

  function buildEntityFilter(entityName, entityId) {
    return [
      { ref: ['entityName'] },
      '=',
      { val: entityName },
      'and',
      { ref: ['entityId'] },
      '=',
      { val: entityId }
    ];
  }

  function combineFiltersWithOr(filters) {
    const where = [];

    filters.forEach((filter, index) => {
      if (index > 0) {
        where.push('or');
      }

      where.push('(', ...filter, ')');
    });

    return where;
  }

  async function getEmployeeById(tx, employeeId) {
    return tx.run(
      SELECT.one
        .from(Employee)
        .where({ ID: employeeId })
    );
  }

  async function getOnboardingProcessIdsForEmployee(tx, employeeId) {
    if (!OnboardingProcess) {
      return [];
    }

    const rows = await tx.run(
      SELECT
        .from(OnboardingProcess)
        .columns('ID')
        .where({ employee_ID: employeeId })
    );

    return rows.map(row => row.ID);
  }

  async function getTaskIdsForEmployee(tx, employeeId) {
    if (!Task) {
      return [];
    }

    const rows = await tx.run(
      SELECT
        .from(Task)
        .columns('ID')
        .where({ assignedTo_ID: employeeId })
    );

    return rows.map(row => row.ID);
  }

  async function getDocumentIdsForEmployee(tx, employeeId) {
    if (!Document) {
      return [];
    }

    const rows = await tx.run(
      SELECT
        .from(Document)
        .columns('ID')
        .where({ employee_ID: employeeId })
    );

    return rows.map(row => row.ID);
  }

  async function getApprovalIdsForEmployee(tx, employeeId) {
    if (!Approval) {
      return [];
    }

    const rows = await tx.run(
      SELECT
        .from(Approval)
        .columns('ID')
        .where([
          { ref: ['requestedBy_ID'] },
          '=',
          { val: employeeId },
          'or',
          { ref: ['approvedBy_ID'] },
          '=',
          { val: employeeId },
          'or',
          { ref: ['delegatedTo_ID'] },
          '=',
          { val: employeeId }
        ])
    );

    return rows.map(row => row.ID);
  }

  async function getAssetAllocationIdsForEmployee(tx, employeeId) {
    if (!AssetAllocation) {
      return [];
    }

    const rows = await tx.run(
      SELECT
        .from(AssetAllocation)
        .columns('ID')
        .where({ employee_ID: employeeId })
    );

    return rows.map(row => row.ID);
  }

  /*
   * ------------------------------------------------------------------
   * Guard write operations
   * ------------------------------------------------------------------
   *
   * Audit logs should be system-generated.
   * The API is intentionally read-only.
   */

  this.before(['CREATE', 'UPDATE', 'DELETE'], 'AuditLogs', req => {
    return req.reject(405, 'Audit logs are read-only.');
  });

  /*
   * ------------------------------------------------------------------
   * Explicit READ handler
   * ------------------------------------------------------------------
   *
   * Prevents CAP/HANA from querying:
   * AUDITLOGSERVICE_AUDITLOGS
   *
   * Always reads from:
   * onboarding.AuditLog
   */

  this.on('READ', 'AuditLogs', async req => {
    const tx = cds.tx(req);

    /*
     * Single audit log read:
     * GET /odata/v4/audit-log-service/AuditLogs(ID)
     */
    if (req.data && req.data.ID) {
      return tx.run(
        SELECT.one
          .from(AuditLog)
          .where({ ID: req.data.ID })
      );
    }

    /*
     * Full audit log list.
     */
    return tx.run(
      SELECT
        .from(AuditLog)
        .orderBy('changedAt desc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * AuditLogsByEntity(entityName, entityId)
   * ------------------------------------------------------------------
   *
   * Example:
   * GET /odata/v4/audit-log-service/AuditLogsByEntity(entityName='Document',entityId='...')
   */

  this.on('AuditLogsByEntity', async req => {
    const tx = cds.tx(req);

    const entityName = normalizeString(req.data.entityName);
    const entityId = normalizeString(req.data.entityId);

    if (isBlank(entityName)) {
      return req.reject(400, 'entityName is required.');
    }

    if (isBlank(entityId)) {
      return req.reject(400, 'entityId is required.');
    }

    return tx.run(
      SELECT
        .from(AuditLog)
        .where({
          entityName,
          entityId
        })
        .orderBy('changedAt desc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * EmployeeAuditHistory(employeeId)
   * ------------------------------------------------------------------
   *
   * Returns audit logs related to:
   * - Employee
   * - OnboardingProcess
   * - Task
   * - Document
   * - Approval
   * - AssetAllocation
   */

  this.on('EmployeeAuditHistory', async req => {
    const tx = cds.tx(req);

    const { employeeId } = req.data;

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    const employee = await getEmployeeById(tx, employeeId);

    if (!employee) {
      return req.reject(404, 'Employee not found.');
    }

    const filters = [];

    /*
     * Direct employee audit logs.
     */
    filters.push(
      buildEntityFilter('Employee', employeeId)
    );

    /*
     * OnboardingProcess logs.
     */
    const onboardingProcessIds = await getOnboardingProcessIdsForEmployee(tx, employeeId);

    onboardingProcessIds.forEach(id => {
      filters.push(
        buildEntityFilter('OnboardingProcess', id)
      );
    });

    /*
     * Task logs.
     */
    const taskIds = await getTaskIdsForEmployee(tx, employeeId);

    taskIds.forEach(id => {
      filters.push(
        buildEntityFilter('Task', id)
      );
    });

    /*
     * Document logs.
     */
    const documentIds = await getDocumentIdsForEmployee(tx, employeeId);

    documentIds.forEach(id => {
      filters.push(
        buildEntityFilter('Document', id)
      );
    });

    /*
     * Approval logs.
     */
    const approvalIds = await getApprovalIdsForEmployee(tx, employeeId);

    approvalIds.forEach(id => {
      filters.push(
        buildEntityFilter('Approval', id)
      );
    });

    /*
     * AssetAllocation logs.
     */
    const assetAllocationIds = await getAssetAllocationIdsForEmployee(tx, employeeId);

    assetAllocationIds.forEach(id => {
      filters.push(
        buildEntityFilter('AssetAllocation', id)
      );
    });

    if (filters.length === 0) {
      return [];
    }

    const where = combineFiltersWithOr(filters);

    return tx.run(
      SELECT
        .from(AuditLog)
        .where(where)
        .orderBy('changedAt desc')
    );
  });

  LOG.info('AuditLogService initialized successfully.');
});
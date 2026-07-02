const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {
  const LOG = cds.log('asset-service');

  /*
   * IMPORTANT:
   * Use real DB entities from db/schema.cds.
   * Do NOT use this.entities.Assets or this.entities.AssetAllocations for DB operations.
   */
  const {
    Employee,
    Asset,
    AssetAllocation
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

  function todayDate() {
    return new Date().toISOString().slice(0, 10);
  }

  function now() {
    return new Date();
  }

  function normalizeAssetStatus(status) {
    const value = String(status || '').trim();

    const allowedStatuses = [
      'Available',
      'Reserved',
      'Allocated',
      'Repair',
      'Lost'
    ];

    return allowedStatuses.includes(value) ? value : null;
  }

  function normalizeAllocationStatus(status) {
    const value = String(status || '').trim();

    const allowedStatuses = [
      'Reserved',
      'Allocated',
      'Returned'
    ];

    return allowedStatuses.includes(value) ? value : null;
  }

  async function getEmployeeById(tx, employeeId) {
    return tx.run(
      SELECT.one
        .from(Employee)
        .where({ ID: employeeId })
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

  async function getAssetById(tx, assetId) {
    return tx.run(
      SELECT.one
        .from(Asset)
        .where({ ID: assetId })
    );
  }

  async function getAllocationById(tx, allocationId) {
    return tx.run(
      SELECT.one
        .from(AssetAllocation)
        .where({ ID: allocationId })
    );
  }

  async function ensureAssetExists(req, tx, assetId) {
    if (!assetId) {
      return req.reject(400, 'assetId is required.');
    }

    const asset = await getAssetById(tx, assetId);

    if (!asset) {
      return req.reject(404, 'Asset not found.');
    }

    return asset;
  }

  async function ensureAllocationExists(req, tx, allocationId) {
    if (!allocationId) {
      return req.reject(400, 'allocationId is required.');
    }

    const allocation = await getAllocationById(tx, allocationId);

    if (!allocation) {
      return req.reject(404, 'Asset allocation not found.');
    }

    return allocation;
  }

  async function ensureCurrentCandidateOwnsAllocation(req, allocation) {
    if (hasRole(req, 'HRRole') || hasRole(req, 'ITRole')) {
      return true;
    }

    const employee = await getEmployeeForCurrentUser(req);

    if (!employee) {
      return req.reject(403, 'No employee profile found for current user.');
    }

    if (allocation.employee_ID !== employee.ID) {
      return req.reject(403, 'You are not authorized to access this asset allocation.');
    }

    return true;
  }

  /*
   * ------------------------------------------------------------------
   * Entity validations
   * ------------------------------------------------------------------
   */

  this.before('CREATE', 'Assets', async req => {
    const data = req.data;

    if (!data.assetId) {
      return req.reject(400, 'assetId is required.');
    }

    if (!data.assetType_code) {
      return req.reject(400, 'assetType_code is required.');
    }

    if (!data.status) {
      data.status = 'Available';
    }

    const normalizedStatus = normalizeAssetStatus(data.status);

    if (!normalizedStatus) {
      return req.reject(
        400,
        'Invalid asset status. Allowed values: Available, Reserved, Allocated, Repair, Lost.'
      );
    }

    data.status = normalizedStatus;

    const tx = cds.tx(req);

    const existingByAssetId = await tx.run(
      SELECT.one
        .from(Asset)
        .columns('ID')
        .where({ assetId: data.assetId })
    );

    if (existingByAssetId) {
      return req.reject(409, `Asset ID ${data.assetId} already exists.`);
    }

    if (data.serialNumber) {
      const existingBySerial = await tx.run(
        SELECT.one
          .from(Asset)
          .columns('ID')
          .where({ serialNumber: data.serialNumber })
      );

      if (existingBySerial) {
        return req.reject(409, `Serial number ${data.serialNumber} already exists.`);
      }
    }
  });

  this.before('UPDATE', 'Assets', req => {
    const data = req.data;

    if (data.status) {
      const normalizedStatus = normalizeAssetStatus(data.status);

      if (!normalizedStatus) {
        return req.reject(
          400,
          'Invalid asset status. Allowed values: Available, Reserved, Allocated, Repair, Lost.'
        );
      }

      data.status = normalizedStatus;
    }
  });

  this.before('CREATE', 'AssetAllocations', async req => {
    const data = req.data;

    if (!data.employee_ID) {
      return req.reject(400, 'employee_ID is required.');
    }

    if (!data.asset_ID) {
      return req.reject(400, 'asset_ID is required.');
    }

    if (!data.status) {
      data.status = 'Allocated';
    }

    const normalizedStatus = normalizeAllocationStatus(data.status);

    if (!normalizedStatus) {
      return req.reject(
        400,
        'Invalid allocation status. Allowed values: Reserved, Allocated, Returned.'
      );
    }

    data.status = normalizedStatus;

    if (!data.allocationDate) {
      data.allocationDate = todayDate();
    }

    if (data.receiptConfirmed === undefined || data.receiptConfirmed === null) {
      data.receiptConfirmed = false;
    }
  });

  /*
   * ------------------------------------------------------------------
   * Explicit READ handlers
   * ------------------------------------------------------------------
   * Prevent CAP/HANA from querying:
   * ASSETSERVICE_ASSETS or ASSETSERVICE_ASSETALLOCATIONS.
   */

  this.on('READ', 'Assets', async req => {
    const tx = cds.tx(req);

    if (req.data && req.data.ID) {
      return tx.run(
        SELECT.one
          .from(Asset)
          .where({ ID: req.data.ID })
      );
    }

    return tx.run(
      SELECT
        .from(Asset)
        .orderBy('assetId asc')
    );
  });

  this.on('READ', 'AssetAllocations', async req => {
    const tx = cds.tx(req);

    if (req.data && req.data.ID) {
      const allocation = await tx.run(
        SELECT.one
          .from(AssetAllocation)
          .where({ ID: req.data.ID })
      );

      if (!allocation) {
        return null;
      }

      await ensureCurrentCandidateOwnsAllocation(req, allocation);
      return allocation;
    }

    if (hasRole(req, 'HRRole') || hasRole(req, 'ITRole')) {
      return tx.run(
        SELECT
          .from(AssetAllocation)
          .orderBy('allocationDate desc')
      );
    }

    const employee = await getEmployeeForCurrentUser(req);

    if (!employee) {
      return [];
    }

    return tx.run(
      SELECT
        .from(AssetAllocation)
        .where({ employee_ID: employee.ID })
        .orderBy('allocationDate desc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * AvailableAssets()
   * ------------------------------------------------------------------
   */

  this.on('AvailableAssets', async req => {
    const tx = cds.tx(req);

    return tx.run(
      SELECT
        .from(Asset)
        .where({ status: 'Available' })
        .orderBy('assetId asc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * allocateAsset(employeeId, assetId, comments)
   * ------------------------------------------------------------------
   */

  this.on('allocateAsset', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    const {
      employeeId,
      assetId,
      comments
    } = req.data;

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    const employee = await getEmployeeById(tx, employeeId);

    if (!employee) {
      return req.reject(404, 'Employee not found.');
    }

    const asset = await ensureAssetExists(req, tx, assetId);

    if (asset.status !== 'Available' && asset.status !== 'Reserved') {
      return req.reject(400, `Asset cannot be allocated because its status is ${asset.status}.`);
    }

    const existingOpenAllocation = await tx.run(
      SELECT.one
        .from(AssetAllocation)
        .where([
          { ref: ['asset_ID'] },
          '=',
          { val: assetId },
          'and',
          { ref: ['status'] },
          'in',
          { list: [{ val: 'Allocated' }, { val: 'Reserved' }] }
        ])
    );

    if (
      existingOpenAllocation &&
      existingOpenAllocation.employee_ID !== employeeId
    ) {
      return req.reject(409, 'Asset already has an open allocation/reservation.');
    }

    let allocationId = existingOpenAllocation?.ID;

    if (existingOpenAllocation) {
      await tx.run(
        UPDATE(AssetAllocation)
          .set({
            status: 'Allocated',
            allocationDate: todayDate(),
            allocatedBy: userInfo.userId,
            comments: comments || existingOpenAllocation.comments || null
          })
          .where({ ID: existingOpenAllocation.ID })
      );
    } else {
      allocationId = cds.utils.uuid();

      await tx.run(
        INSERT.into(AssetAllocation).entries({
          ID: allocationId,
          allocationDate: todayDate(),
          status: 'Allocated',
          employee_ID: employeeId,
          asset_ID: assetId,
          allocatedBy: userInfo.userId,
          receiptConfirmed: false,
          comments: comments || null
        })
      );
    }

    await tx.run(
      UPDATE(Asset)
        .set({
          status: 'Allocated'
        })
        .where({ ID: assetId })
    );

    LOG.info(`Asset ${assetId} allocated to ${employeeId} by ${userInfo.userId}`);

    return {
      success: true,
      message: 'Asset allocated successfully.',
      ID: allocationId
    };
  });

  /*
   * ------------------------------------------------------------------
   * reserveAsset(employeeId, assetId, comments)
   * ------------------------------------------------------------------
   */

  this.on('reserveAsset', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    const {
      employeeId,
      assetId,
      comments
    } = req.data;

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    const employee = await getEmployeeById(tx, employeeId);

    if (!employee) {
      return req.reject(404, 'Employee not found.');
    }

    const asset = await ensureAssetExists(req, tx, assetId);

    if (asset.status !== 'Available') {
      return req.reject(400, `Only Available assets can be reserved. Current status: ${asset.status}.`);
    }

    const allocationId = cds.utils.uuid();

    await tx.run(
      INSERT.into(AssetAllocation).entries({
        ID: allocationId,
        allocationDate: todayDate(),
        status: 'Reserved',
        employee_ID: employeeId,
        asset_ID: assetId,
        allocatedBy: userInfo.userId,
        receiptConfirmed: false,
        comments: comments || null
      })
    );

    await tx.run(
      UPDATE(Asset)
        .set({
          status: 'Reserved'
        })
        .where({ ID: assetId })
    );

    LOG.info(`Asset ${assetId} reserved for ${employeeId} by ${userInfo.userId}`);

    return {
      success: true,
      message: 'Asset reserved successfully.',
      ID: allocationId
    };
  });

  /*
   * ------------------------------------------------------------------
   * returnAsset(allocationId, returnDate, comments)
   * ------------------------------------------------------------------
   */

  this.on('returnAsset', async req => {
    const tx = cds.tx(req);

    const {
      allocationId,
      returnDate,
      comments
    } = req.data;

    const allocation = await ensureAllocationExists(req, tx, allocationId);

    if (allocation.status === 'Returned') {
      return {
        success: true,
        message: 'Asset is already returned.',
        ID: allocationId
      };
    }

    await tx.run(
      UPDATE(AssetAllocation)
        .set({
          status: 'Returned',
          returnDate: returnDate || todayDate(),
          comments: comments || allocation.comments || null
        })
        .where({ ID: allocationId })
    );

    if (allocation.asset_ID) {
      await tx.run(
        UPDATE(Asset)
          .set({
            status: 'Available'
          })
          .where({ ID: allocation.asset_ID })
      );
    }

    return {
      success: true,
      message: 'Asset returned successfully.',
      ID: allocationId
    };
  });

  /*
   * ------------------------------------------------------------------
   * EmployeeAssets(employeeId)
   * ------------------------------------------------------------------
   */

  this.on('EmployeeAssets', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    if (hasRole(req, 'CandidateRole') && !hasRole(req, 'HRRole') && !hasRole(req, 'ITRole')) {
      const currentEmployee = await getEmployeeForCurrentUser(req);

      if (!currentEmployee || currentEmployee.ID !== employeeId) {
        return req.reject(403, 'You can only view your own assets.');
      }
    }

    const employee = await getEmployeeById(tx, employeeId);

    if (!employee) {
      return req.reject(404, 'Employee not found.');
    }

    return tx.run(
      SELECT
        .from(AssetAllocation)
        .where({ employee_ID: employeeId })
        .orderBy('allocationDate desc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * markAssetUnderRepair(assetId, reason)
   * ------------------------------------------------------------------
   */

  this.on('markAssetUnderRepair', async req => {
    const tx = cds.tx(req);

    const {
      assetId,
      reason
    } = req.data;

    const asset = await ensureAssetExists(req, tx, assetId);

    if (asset.status === 'Allocated') {
      return req.reject(400, 'Allocated asset cannot be directly marked under repair. Return it first.');
    }

    await tx.run(
      UPDATE(Asset)
        .set({
          status: 'Repair',
          remarks: reason || asset.remarks || null
        })
        .where({ ID: assetId })
    );

    return {
      success: true,
      message: 'Asset marked under repair successfully.',
      ID: assetId
    };
  });

  /*
   * ------------------------------------------------------------------
   * markAssetLost(assetId, reason)
   * ------------------------------------------------------------------
   */

  this.on('markAssetLost', async req => {
    const tx = cds.tx(req);

    const {
      assetId,
      reason
    } = req.data;

    const asset = await ensureAssetExists(req, tx, assetId);

    await tx.run(
      UPDATE(Asset)
        .set({
          status: 'Lost',
          remarks: reason || asset.remarks || null
        })
        .where({ ID: assetId })
    );

    await tx.run(
      UPDATE(AssetAllocation)
        .set({
          status: 'Returned',
          returnDate: todayDate(),
          comments: reason || 'Asset marked lost.'
        })
        .where({
          asset_ID: assetId,
          status: 'Allocated'
        })
    );

    return {
      success: true,
      message: 'Asset marked as lost successfully.',
      ID: assetId
    };
  });

  /*
   * ------------------------------------------------------------------
   * AssetHistory(assetId)
   * ------------------------------------------------------------------
   */

  this.on('AssetHistory', async req => {
    const tx = cds.tx(req);
    const { assetId } = req.data;

    const asset = await ensureAssetExists(req, tx, assetId);

    const allocations = await tx.run(
      SELECT
        .from(AssetAllocation)
        .where({ asset_ID: asset.ID })
        .orderBy('allocationDate desc')
    );

    const employeeIds = [
      ...new Set(
        allocations
          .map(item => item.employee_ID)
          .filter(Boolean)
      )
    ];

    let employeesById = {};

    if (employeeIds.length > 0) {
      const employees = await tx.run(
        SELECT
          .from(Employee)
          .where({ ID: { in: employeeIds } })
      );

      employeesById = employees.reduce((map, employee) => {
        map[employee.ID] = employee;
        return map;
      }, {});
    }

    return allocations.map(allocation => {
      const employee = employeesById[allocation.employee_ID];

      return {
        assetId: asset.ID,
        employeeId: allocation.employee_ID,
        employeeName: employee
          ? `${employee.firstName || ''} ${employee.lastName || ''}`.trim()
          : '',
        allocationDate: allocation.allocationDate,
        returnDate: allocation.returnDate,
        status: allocation.status,
        comments: allocation.comments
      };
    });
  });

  /*
   * ------------------------------------------------------------------
   * confirmAssetReceipt(allocationId, comments)
   * ------------------------------------------------------------------
   */

  this.on('confirmAssetReceipt', async req => {
    const tx = cds.tx(req);

    const {
      allocationId,
      comments
    } = req.data;

    const allocation = await ensureAllocationExists(req, tx, allocationId);

    await ensureCurrentCandidateOwnsAllocation(req, allocation);

    if (allocation.status !== 'Allocated') {
      return req.reject(400, 'Only allocated assets can be confirmed.');
    }

    if (allocation.receiptConfirmed) {
      return {
        success: true,
        message: 'Asset receipt is already confirmed.',
        ID: allocationId
      };
    }

    await tx.run(
      UPDATE(AssetAllocation)
        .set({
          receiptConfirmed: true,
          receiptConfirmedAt: now(),
          comments: comments || allocation.comments || null
        })
        .where({ ID: allocationId })
    );

    return {
      success: true,
      message: 'Asset receipt confirmed successfully.',
      ID: allocationId
    };
  });
});
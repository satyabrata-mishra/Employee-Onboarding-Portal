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
    AssetAllocation,
    AssetRequest,
    AssetRequestItem,
    AssetHistory,
    Notification,
    Task
  } = cds.entities('onboarding');

  this.before('READ', 'AssetRequests', async req => {
    // IT and HR can read all
    if (req.user?.is('ITRole') || req.user?.is('HRRole')) return;

    if (req.user?.is('ManagerRole')) {
      const manager = await getEmployeeForCurrentUser(req);
      if (manager) {
        req.query.where({ requestedBy_ID: manager.ID });
      }
    } else if (req.user?.is('CandidateRole')) {
      const employee = await getEmployeeForCurrentUser(req);
      if (employee) {
        req.query.where({ employee_ID: employee.ID });
      }
    }
  });

  this.before('READ', 'AssetRequestItems', async req => {
    // IT and HR can read all
    if (req.user?.is('ITRole') || req.user?.is('HRRole')) return;

    if (req.user?.is('ManagerRole')) {
      const manager = await getEmployeeForCurrentUser(req);
      if (manager) {
        req.query.where({ 'request.requestedBy_ID': manager.ID });
      }
    } else if (req.user?.is('CandidateRole')) {
      const employee = await getEmployeeForCurrentUser(req);
      if (employee) {
        req.query.where({ 'request.employee_ID': employee.ID });
      }
    }
  });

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

  async function sendNotification(tx, recipientId, recipientRole, title, message, type, relatedEntity, relatedEntityId) {
    try {
      const activeTx = tx || cds.db;
      await activeTx.run(
        INSERT.into(Notification).entries({
          ID: cds.utils.uuid(),
          recipientId: recipientId || '',
          recipientRole: recipientRole || '',
          title,
          message,
          type: type || 'Asset',
          priority: 'High',
          status: 'Unread',
          relatedEntity: relatedEntity || 'Asset',
          relatedEntityId: relatedEntityId || '',
          createdAt: now()
        })
      );
    } catch (err) {
      LOG.warn('Failed to send notification:', err.message);
    }
  }

  async function logAssetHistory(tx, assetId, performedBy, prevStatus, newStatus, comments) {
    try {
      const activeTx = tx || cds.db;
      await activeTx.run(
        INSERT.into(AssetHistory).entries({
          ID: cds.utils.uuid(),
          asset_ID: assetId,
          timestamp: now(),
          performedBy: performedBy || 'System',
          prevStatus: prevStatus || 'N/A',
          newStatus: newStatus || 'N/A',
          comments: comments || ''
        })
      );
    } catch (err) {
      LOG.warn('Failed to log asset history:', err.message);
    }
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
    const query = req.query.from(Asset);
    return tx.run(query);
  });

  this.on('READ', 'AssetAllocations', async req => {
    const tx = cds.tx(req);
    const query = req.query.from(AssetAllocation);

    if (req.data && req.data.ID) {
      const allocation = await tx.run(query);
      if (!allocation) {
        return null;
      }

      await ensureCurrentCandidateOwnsAllocation(req, allocation);
      return allocation;
    }

    if (hasRole(req, 'HRRole') || hasRole(req, 'ITRole')) {
      return tx.run(query);
    }

    const employee = await getEmployeeForCurrentUser(req);
    if (!employee) {
      return [];
    }

    query.where({ employee_ID: employee.ID });
    return tx.run(query);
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
        .columns(alloc => {
          alloc('*');
          alloc.asset(a => {
            a('*');
            a.assetType('*');
          });
        })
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

    if (allocation.status !== 'Allocated' && allocation.status !== 'Reserved') {
      return req.reject(400, 'Only allocated or reserved assets can be confirmed.');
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
          status: 'Allocated',
          comments: comments || allocation.comments || null
        })
        .where({ ID: allocationId })
    );

    if (allocation.asset_ID) {
      await tx.run(
        UPDATE(Asset)
          .set({ status: 'Allocated' })
          .where({ ID: allocation.asset_ID })
      );
    }

    // Notify Manager and IT Team that the candidate has confirmed receipt
    try {
      const employee = await tx.run(SELECT.one.from(Employee).where({ ID: allocation.employee_ID }));
      const employeeName = employee ? `${employee.firstName} ${employee.lastName}` : 'Candidate';

      let modelName = 'Device';
      if (allocation.asset_ID) {
        const asset = await tx.run(SELECT.one.from(Asset).where({ ID: allocation.asset_ID }));
        if (asset) modelName = asset.model || 'Device';
      }

      let manager = null;
      if (allocation.requestItem_ID) {
        const item = await tx.run(SELECT.one.from(AssetRequestItem).where({ ID: allocation.requestItem_ID }));
        if (item && item.request_ID) {
          const parentReq = await tx.run(SELECT.one.from(AssetRequest).where({ ID: item.request_ID }));
          if (parentReq && parentReq.requestedBy_ID) {
            manager = await tx.run(SELECT.one.from(Employee).where({ ID: parentReq.requestedBy_ID }));
          }
        }
      } else if (employee && employee.manager_ID) {
        manager = await tx.run(SELECT.one.from(Employee).where({ ID: employee.manager_ID }));
      }

      if (manager && manager.userId) {
        await sendNotification(
          tx,
          manager.userId,
          '',
          'Asset Received by Candidate',
          `Employee ${employeeName} has confirmed receipt of their allocated ${modelName}.`,
          'Asset',
          'AssetAllocation',
          allocationId
        );
      }

      await sendNotification(
        tx,
        '',
        'ITRole',
        'Asset Received by Candidate',
        `Employee ${employeeName} has confirmed receipt of their allocated ${modelName}.`,
        'Asset',
        'AssetAllocation',
        allocationId
      );
    } catch (err) {
      LOG.warn('Failed to notify Manager and IT of receipt confirmation:', err.message);
    }

    return {
      success: true,
      message: 'Asset receipt confirmed successfully.',
      ID: allocationId
    };
  });

  /* ------------------------------------------------------------------
   * createAssetRequest(employeeId, justification, requiredDate, items)
   * ------------------------------------------------------------------ */
  this.on('createAssetRequest', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);
    const { employeeId, justification, requiredDate, items } = req.data;

    if (!employeeId) return req.reject(400, 'Employee ID is required.');
    if (!items || !items.length) return req.reject(400, 'At least one asset item must be requested.');

    // Find the manager's employee record
    const manager = await getEmployeeForCurrentUser(req);
    if (!manager) return req.reject(403, 'Only registered managers can request assets.');

    // Verify employee reports to this manager
    const employee = await tx.run(SELECT.one.from(Employee).where({ ID: employeeId }));
    if (!employee) return req.reject(404, 'Employee not found.');
    if (employee.manager_ID !== manager.ID) {
      return req.reject(403, 'You can only request assets for employees in your reporting team.');
    }

    const requestId = cds.utils.uuid();
    await tx.run(
      INSERT.into(AssetRequest).entries({
        ID: requestId,
        employee_ID: employeeId,
        requestedBy_ID: manager.ID,
        requestDate: now(),
        status: 'Submitted',
        justification: justification || null,
        requiredDate: requiredDate || null
      })
    );

    for (const item of items) {
      await tx.run(
        INSERT.into(AssetRequestItem).entries({
          ID: cds.utils.uuid(),
          request_ID: requestId,
          assetType_code: item.assetType_code,
          quantity: item.quantity || 1,
          status: 'Pending',
          remarks: null
        })
      );
    }

    // Notify IT Team
    await sendNotification(
      tx,
      '', // recipientId
      'ITRole', // recipientRole
      'New Asset Request Submitted',
      `Manager ${manager.firstName} ${manager.lastName} has submitted an asset request for ${employee.firstName} ${employee.lastName}.`,
      'Asset',
      'AssetRequest',
      requestId
    );

    // Notify Candidate
    if (employee && employee.userId) {
      await sendNotification(
        tx,
        employee.userId, // recipientId (candidate's username)
        '', // recipientRole
        'Asset Request Submitted',
        `Your manager ${manager.firstName} ${manager.lastName} has submitted an asset request for your onboarding.`,
        'Asset',
        'AssetRequest',
        requestId
      );
    }

    return {
      success: true,
      message: 'Asset request submitted successfully to the IT team.',
      ID: requestId
    };
  });

  /* ------------------------------------------------------------------
   * reviewRequestItem(itemId, status, comments)
   * ------------------------------------------------------------------ */
  this.on('reviewRequestItem', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);
    const { itemId, status, comments } = req.data;

    if (!itemId) return req.reject(400, 'Item ID is required.');
    if (status !== 'Approved' && status !== 'Rejected') {
      return req.reject(400, "Status must be 'Approved' or 'Rejected'.");
    }
    if (status === 'Rejected' && !comments) {
      return req.reject(400, 'Comments are mandatory when rejecting a request item.');
    }

    const item = await tx.run(SELECT.one.from(AssetRequestItem).where({ ID: itemId }));
    if (!item) return req.reject(404, 'Asset request item not found.');

    await tx.run(
      UPDATE(AssetRequestItem)
        .set({ status: status, remarks: comments || null })
        .where({ ID: itemId })
    );

    // Update parent request status dynamically based on all items
    const allItems = await tx.run(SELECT.from(AssetRequestItem).where({ request_ID: item.request_ID }));
    const parentRequest = await tx.run(SELECT.one.from(AssetRequest).where({ ID: item.request_ID }));
    
    let allRejected = allItems.every(i => i.status === 'Rejected');
    let allApprovedOrRejected = allItems.every(i => i.status === 'Approved' || i.status === 'Rejected');

    let newParentStatus = parentRequest.status;
    if (allRejected) {
      newParentStatus = 'Rejected';
    } else if (allApprovedOrRejected) {
      newParentStatus = 'Approved';
    } else {
      newParentStatus = 'Pending IT Review';
    }

    await tx.run(
      UPDATE(AssetRequest)
        .set({ status: newParentStatus })
        .where({ ID: item.request_ID })
    );

    // Notify Manager
    const manager = await tx.run(SELECT.one.from(Employee).where({ ID: parentRequest.requestedBy_ID }));
    if (manager && manager.userId) {
      await sendNotification(
        tx,
        manager.userId,
        '', // recipientRole
        `Asset Request Item Reviewed: ${status}`,
        `Your request for category "${item.assetType_code}" has been ${status.toLowerCase()} by IT. Comments: ${comments || 'None'}`,
        'Asset',
        'AssetRequest',
        parentRequest.ID
      );
    }

    // Notify Candidate
    const candidate = await tx.run(SELECT.one.from(Employee).where({ ID: parentRequest.employee_ID }));
    if (candidate && candidate.userId) {
      await sendNotification(
        tx,
        candidate.userId,
        '', // recipientRole
        `Asset Request Updated by IT: ${status}`,
        `Your requested asset of type "${item.assetType_code}" has been ${status.toLowerCase()} by the IT team. Comments: ${comments || 'None'}`,
        'Asset',
        'AssetRequest',
        parentRequest.ID
      );
    }

    return {
      success: true,
      message: `Request item has been successfully ${status.toLowerCase()}.`,
      ID: itemId
    };
  });

  /* ------------------------------------------------------------------
   * allocateRequestedAsset(itemId, assetId, expectedReturnDate, remarks)
   * ------------------------------------------------------------------ */
  this.on('allocateRequestedAsset', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);
    const { itemId, assetId, expectedReturnDate, remarks } = req.data;

    if (!itemId) return req.reject(400, 'Item ID is required.');
    if (!assetId) return req.reject(400, 'Asset ID is required.');

    const item = await tx.run(SELECT.one.from(AssetRequestItem).where({ ID: itemId }));
    if (!item) return req.reject(404, 'Asset request item not found.');

    const asset = await tx.run(SELECT.one.from(Asset).where({ ID: assetId }));
    if (!asset) return req.reject(404, 'Asset not found in inventory.');
    if (asset.status !== 'Available') {
      return req.reject(409, `Asset is not available (Current status: ${asset.status}).`);
    }

    const parentRequest = await tx.run(SELECT.one.from(AssetRequest).where({ ID: item.request_ID }));

    // Create the allocation record as Reserved
    const allocationId = cds.utils.uuid();
    await tx.run(
      INSERT.into(AssetAllocation).entries({
        ID: allocationId,
        allocationDate: todayDate(),
        returnDate: expectedReturnDate || null,
        status: 'Reserved',
        employee_ID: parentRequest.employee_ID,
        asset_ID: assetId,
        allocatedBy: userInfo.userId || 'IT Team',
        receiptConfirmed: false,
        comments: remarks || null,
        requestItem_ID: itemId
      })
    );

    // Update item to Allocated and link the asset
    await tx.run(
      UPDATE(AssetRequestItem)
        .set({ status: 'Allocated', allocatedAsset_ID: assetId })
        .where({ ID: itemId })
    );

    // Update inventory status
    await tx.run(
      UPDATE(Asset)
        .set({ status: 'Reserved' })
        .where({ ID: assetId })
    );

    // Log history
    await logAssetHistory(
      tx,
      assetId,
      userInfo.userId || 'IT Team',
      'Available',
      'Reserved',
      `Allocated to request item: ${itemId} for employee ${parentRequest.employee_ID}`
    );

    // Update parent request status
    const allItems = await tx.run(SELECT.from(AssetRequestItem).where({ request_ID: item.request_ID }));
    const allAllocatedOrRejected = allItems.every(i => i.status === 'Allocated' || i.status === 'Rejected');
    
    let newParentStatus = parentRequest.status;
    if (allAllocatedOrRejected) {
      newParentStatus = 'Fully Allocated';
    } else {
      newParentStatus = 'Partially Allocated';
    }

    await tx.run(
      UPDATE(AssetRequest)
        .set({ status: newParentStatus })
        .where({ ID: item.request_ID })
    );

    return {
      success: true,
      message: 'Asset successfully allocated and reserved from inventory.',
      ID: allocationId
    };
  });

  /* ------------------------------------------------------------------
   * handOverAsset(allocationId)
   * ------------------------------------------------------------------ */
  this.on('handOverAsset', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);
    const { allocationId } = req.data;

    if (!allocationId) return req.reject(400, 'Allocation ID is required.');

    const allocation = await tx.run(SELECT.one.from(AssetAllocation).where({ ID: allocationId }));
    if (!allocation) return req.reject(404, 'Asset allocation record not found.');

    await tx.run(
      UPDATE(AssetAllocation)
        .set({ status: 'Handed Over' })
        .where({ ID: allocationId })
    );

    // If linked to a request item, update its status
    if (allocation.requestItem_ID) {
      await tx.run(
        UPDATE(AssetRequestItem)
          .set({ status: 'Handed Over' })
          .where({ ID: allocation.requestItem_ID })
      );
      
      const item = await tx.run(SELECT.one.from(AssetRequestItem).where({ ID: allocation.requestItem_ID }));
      await tx.run(
        UPDATE(AssetRequest)
          .set({ status: 'Employee Confirmation Pending' })
          .where({ ID: item.request_ID })
      );
    }

    // Log history
    await logAssetHistory(
      tx,
      allocation.asset_ID,
      userInfo.userId || 'IT Team',
      'Reserved',
      'Handed Over',
      'Asset physically handed over to employee.'
    );

    // Notify employee to confirm receipt
    const employee = await tx.run(SELECT.one.from(Employee).where({ ID: allocation.employee_ID }));
    if (employee && employee.userId) {
      await sendNotification(
        tx,
        employee.userId,
        '', // recipientRole
        'Asset Pending Your Confirmation',
        'Your allocated device has been marked as handed over. Please confirm receipt in the My Assets dashboard.',
        'Asset',
        'AssetAllocation',
        allocationId
      );
    }

    return {
      success: true,
      message: 'Asset marked as handed over. Awaiting employee confirmation.',
      ID: allocationId
    };
  });

  /* ------------------------------------------------------------------
   * confirmAssetReceiptWithIssue(allocationId, status, issueType, issueDetails, comments)
   * ------------------------------------------------------------------ */
  this.on('confirmAssetReceiptWithIssue', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);
    const { allocationId, status, issueType, issueDetails, comments } = req.data;

    if (!allocationId) return req.reject(400, 'Allocation ID is required.');
    if (status !== 'Active' && status !== 'IssueReported') {
      return req.reject(400, "Status must be 'Active' or 'IssueReported'.");
    }

    const allocation = await tx.run(SELECT.one.from(AssetAllocation).where({ ID: allocationId }));
    if (!allocation) return req.reject(404, 'Asset allocation record not found.');

    if (status === 'Active') {
      // Confirmed receipt successfully
      await tx.run(
        UPDATE(AssetAllocation)
          .set({
            status: 'Active',
            receiptConfirmed: true,
            receiptConfirmedAt: now(),
            comments: comments || null
          })
          .where({ ID: allocationId })
      );

      // Update physical asset to Allocated
      await tx.run(
        UPDATE(Asset)
          .set({ status: 'Allocated' })
          .where({ ID: allocation.asset_ID })
      );

      // Log history
      await logAssetHistory(
        tx,
        allocation.asset_ID,
        userInfo.userId || 'Employee',
        'Handed Over',
        'Allocated',
        'Employee confirmed asset receipt: ' + (comments || 'No comments.')
      );

      // Update request item and request status
      if (allocation.requestItem_ID) {
        await tx.run(
          UPDATE(AssetRequestItem)
            .set({ status: 'Confirmed' })
            .where({ ID: allocation.requestItem_ID })
        );

        const item = await tx.run(SELECT.one.from(AssetRequestItem).where({ ID: allocation.requestItem_ID }));
        const allItems = await tx.run(SELECT.from(AssetRequestItem).where({ request_ID: item.request_ID }));
        const allCompletedOrRejected = allItems.every(i => i.status === 'Confirmed' || i.status === 'Rejected');

        if (allCompletedOrRejected) {
          await tx.run(
            UPDATE(AssetRequest)
              .set({ status: 'Active' })
              .where({ ID: item.request_ID })
          );
        }
      }

      // Notify Manager and IT Team that the candidate has confirmed receipt
      try {
        const employee = await tx.run(SELECT.one.from(Employee).where({ ID: allocation.employee_ID }));
        const employeeName = employee ? `${employee.firstName} ${employee.lastName}` : 'Candidate';

        let modelName = 'Device';
        if (allocation.asset_ID) {
          const asset = await tx.run(SELECT.one.from(Asset).where({ ID: allocation.asset_ID }));
          if (asset) modelName = asset.model || 'Device';
        }

        let manager = null;
        if (allocation.requestItem_ID) {
          const item = await tx.run(SELECT.one.from(AssetRequestItem).where({ ID: allocation.requestItem_ID }));
          if (item && item.request_ID) {
            const parentReq = await tx.run(SELECT.one.from(AssetRequest).where({ ID: item.request_ID }));
            if (parentReq && parentReq.requestedBy_ID) {
              manager = await tx.run(SELECT.one.from(Employee).where({ ID: parentReq.requestedBy_ID }));
            }
          }
        } else if (employee && employee.manager_ID) {
          manager = await tx.run(SELECT.one.from(Employee).where({ ID: employee.manager_ID }));
        }

        if (manager && manager.userId) {
          await sendNotification(
            tx,
            manager.userId,
            '', // recipientRole
            'Asset Received by Candidate',
            `Employee ${employeeName} has confirmed receipt of their allocated ${modelName}.`,
            'Asset',
            'AssetAllocation',
            allocationId
          );
        }

        await sendNotification(
          tx,
          '',
          'ITRole', // recipientRole
          'Asset Received by Candidate',
          `Employee ${employeeName} has confirmed receipt of their allocated ${modelName}.`,
          'Asset',
          'AssetAllocation',
          allocationId
        );
      } catch (err) {
        LOG.warn('Failed to notify Manager and IT of receipt confirmation in issue handler:', err.message);
      }
    } else {
      // Issue reported!
      if (!issueType) return req.reject(400, 'Issue Type is required when reporting an issue.');
      if (!issueDetails) return req.reject(400, 'Issue Details are required when reporting an issue.');

      await tx.run(
        UPDATE(AssetAllocation)
          .set({
            status: 'IssueReported',
            reportedIssue: issueType,
            issueDetails: issueDetails,
            issueReportedAt: now(),
            comments: comments || null
          })
          .where({ ID: allocationId })
      );

      // Update request item
      if (allocation.requestItem_ID) {
        await tx.run(
          UPDATE(AssetRequestItem)
            .set({ status: 'IssueReported' })
            .where({ ID: allocation.requestItem_ID })
        );
      }

      // Log history
      await logAssetHistory(
        tx,
        allocation.asset_ID,
        userInfo.userId || 'Employee',
        'Handed Over',
        'IssueReported',
        `Employee reported issue: ${issueType}. Details: ${issueDetails}`
      );

      // Create a Task for the IT department
      const employee = await tx.run(SELECT.one.from(Employee).where({ ID: allocation.employee_ID }));
      const employeeName = employee ? `${employee.firstName} ${employee.lastName}` : 'Employee';
      
      await tx.run(
        INSERT.into(Task).entries({
          ID: cds.utils.uuid(),
          title: `Resolve Asset Allocation Issue: ${issueType} for ${employeeName}`,
          description: `Employee reported an issue with their allocated device. Issue Type: ${issueType}. Details: ${issueDetails}. Employee Comments: ${comments || 'None'}`,
          status: 'Pending',
          priority: 'High',
          dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000), // due in 2 days
          assignedTo_ID: allocation.employee_ID, // keep it linked to the candidate's onboarding context
          taskType: 'ITSupport'
        })
      );

      // Notify IT Team
      await sendNotification(
        tx,
        '', // recipientId
        'ITRole', // recipientRole
        'Asset Issue Reported by Employee',
        `Employee ${employeeName} reported a "${issueType}" issue with their allocated device. A follow-up support task has been created.`,
        'Asset',
        'AssetAllocation',
        allocationId
      );
    }

    return {
      success: true,
      message: status === 'Active' ? 'Asset receipt confirmed.' : 'Issue successfully reported to IT support.',
      ID: allocationId
    };
  });
});
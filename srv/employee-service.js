const cds = require('@sap/cds');
const crypto = require('crypto');

function hashPassword(password) {
  if (!password) return null;
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedPassword) {
  if (!storedPassword) return false;
  const [salt, originalHash] = storedPassword.split(':');
  if (!salt || !originalHash) return false;
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return hash === originalHash;
}

module.exports = cds.service.impl(async function () {
  const { Employees, Notification } = this.entities;

  const LOG = cds.log('employee-service');

  async function sendNotification(tx, recipientId, title, message, type, relatedEntity, relatedEntityId) {
    try {
      const activeTx = tx || cds.db;
      await activeTx.run(
        INSERT.into(Notification).entries({
          ID: cds.utils.uuid(),
          recipientId: recipientId || '',
          title,
          message,
          type: type || 'Onboarding',
          priority: 'High',
          status: 'Unread',
          relatedEntity: relatedEntity || 'OnboardingProcess',
          relatedEntityId: relatedEntityId || '',
          createdAt: new Date()
        })
      );
    } catch (err) {
      LOG.warn('Failed to send notification:', err.message);
    }
  }

  const ROLE_NAMES = [
    'CandidateRole',
    'HRRole',
    'ManagerRole',
    'ITRole'
  ];

  /**
   * Safely reads user attributes from CAP/XSUAA user object.
   * XSUAA attributes can sometimes be arrays, so normalize them.
   */
  function readAttr(user, attrName) {
    const value = user?.attr?.[attrName];

    if (Array.isArray(value)) {
      return value[0];
    }

    return value;
  }

  /**
   * Returns current logged-in user information.
   */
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

    const fullName =
      readAttr(user, 'name') ||
      `${givenName} ${familyName}`.trim() ||
      email ||
      user.id ||
      '';

    return {
      userId: user.id || email || '',
      name: fullName,
      email
    };
  }

  /**
   * Returns all known application roles assigned to current user.
   */
  function getCurrentUserRoles(req) {
    return ROLE_NAMES
      .filter(role => req.user?.is(role))
      .map(role => ({ role }));
  }

  function hasRole(req, role) {
    return Boolean(req.user?.is(role));
  }

  function normalizeEmail(email) {
    return email ? String(email).trim().toLowerCase() : email;
  }

  function isValidEmail(email) {
    if (!email) {
      return true;
    }

    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  /**
   * Finds Employee record matching current logged-in user.
   * Primary matching: userId
   * Fallback matching: email
   */
  async function getEmployeeForCurrentUser(req) {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    let employee = null;

    if (userInfo.userId) {
      employee = await tx.run(
        SELECT.one
          .from('onboarding.Employee')
          .where({ userId: userInfo.userId })
      );
    }

    if (!employee && userInfo.email) {
      employee = await tx.run(
        SELECT.one
          .from('onboarding.Employee')
          .where({ email: normalizeEmail(userInfo.email) })
      );
    }

    if (!employee) {
      const userIdLower = (userInfo.userId || '').toLowerCase();
      const mockRoles = {
        hr: 'HR',
        manager: 'Manager',
        it: 'IT',
        candidate: 'Candidate'
      };
      if (mockRoles[userIdLower]) {
        employee = {
          ID: `mock-${userIdLower}-id`,
          employeeId: `EMP-${userIdLower.toUpperCase()}001`,
          firstName: userIdLower.charAt(0).toUpperCase() + userIdLower.slice(1),
          lastName: 'Mock',
          email: `${userIdLower}@portal.local`,
          role: mockRoles[userIdLower],
          userId: userIdLower,
          isFirstLogin: false,
          status: 'Active'
        };
      }
    }

    return employee;
  }

  /**
   * Generates a simple employee id if HR does not provide one.
   * Example: EMP-1723456789012
   */
  function generateEmployeeId() {
    return `EMP-${Math.floor(100000 + Math.random() * 900000)}`;
  }

  /**
   * Adds default values during Employee creation.
   */
  this.before('CREATE', 'Employees', async req => {
    const data = req.data;

    if (!data.employeeId) {
      data.employeeId = generateEmployeeId();
    }

    if (!data.userId) {
      const first = (data.firstName || '').replace(/\s+/g, '').toLowerCase();
      const last = (data.lastName || '').replace(/\s+/g, '').toLowerCase();
      data.userId = `${first}${last}`;
    }

    // Automatically generate company email address
    const numericPart = (data.employeeId || '').replace(/[^0-9]/g, '');
    const cleanFirst = (data.firstName || '').toLowerCase().replace(/\s+/g, '');
    const cleanLast = (data.lastName || '').toLowerCase().replace(/\s+/g, '');
    const firstLetterOfLast = cleanLast.charAt(0);
    data.email = `${cleanFirst}${firstLetterOfLast}.${numericPart}@nexus360.com`;

    // Generate deterministic default password: EmployeeID@LastName
    const defaultPassword = `${data.employeeId}@${data.lastName || 'Portal'}`;
    data.password = hashPassword(defaultPassword);
    data.isFirstLogin = true;

    // Automatically set status to Created for structured onboarding lifecycle
    if (!data.status || data.status === 'Draft') {
      data.status = 'Created';
    }

    // Automatically associate employee with the creating HR manager
    if (hasRole(req, 'HRRole')) {
      const hr = await getEmployeeForCurrentUser(req);
      if (hr) {
        data.assignedHR_ID = hr.ID;
      }
    }

    if (!data.role) {
      data.role = 'Candidate';
    }

    if (data.resumeParsed === undefined || data.resumeParsed === null) {
      data.resumeParsed = false;
    }

    if (data.email) {
      const tx = cds.tx(req);

      const existing = await tx.run(
        SELECT.one
          .from(Employees)
          .columns('ID')
          .where({ email: data.email })
      );

      if (existing) {
        return req.reject(409, `Employee with email ${data.email} already exists.`);
      }
    }

    if (data.employeeId) {
      const tx = cds.tx(req);

      const existingByEmployeeId = await tx.run(
        SELECT.one
          .from(Employees)
          .columns('ID')
          .where({ employeeId: data.employeeId })
      );

      if (existingByEmployeeId) {
        return req.reject(409, `Employee ID ${data.employeeId} already exists.`);
      }
    }
  });

  /**
   * Basic validation during Employee update.
   */
  this.before('UPDATE', 'Employees', async req => {
    const data = req.data;
    if (data.password) {
      data.password = hashPassword(data.password);
    }

    if (data.email) {
      data.email = normalizeEmail(data.email);
    }

    if (!isValidEmail(data.email)) {
      return req.reject(400, 'Please provide a valid email address.');
    }
  });

  /**
   * Optional manager-level read scoping:
   * - HR can read all employees.
   * - Manager can read own team.
   * - IT can read employees as allowed by @restrict.
   *
   * This keeps manager access cleaner for enterprise usage.
   */
  this.before('READ', 'Employees', async req => {
    if (hasRole(req, 'HRRole') && !hasRole(req, 'AdminRole') && req.user.id !== 'privileged' && req.user.id !== 'any') {
      const hr = await getEmployeeForCurrentUser(req);
      if (hr) {
        const hrFilter = [
          '(',
          { ref: ['role'] },
          '!=',
          { val: 'Candidate' },
          ')',
          'or',
          '(',
          '(',
          { ref: ['assignedHR_ID'] },
          '=',
          { val: hr.ID },
          'or',
          { ref: ['assignedHR_ID'] },
          '=',
          { val: null },
          ')',
          'and',
          { ref: ['role'] },
          '=',
          { val: 'Candidate' },
          ')'
        ];
        if (req.query.SELECT.where) {
          req.query.SELECT.where = [
            '(',
            ...req.query.SELECT.where,
            ')',
            'and',
            '(',
            ...hrFilter,
            ')'
          ];
        } else {
          req.query.SELECT.where = hrFilter;
        }
      }
      return;
    }

    if (hasRole(req, 'ManagerRole') && !hasRole(req, 'HRRole')) {
      const manager = await getEmployeeForCurrentUser(req);

      if (!manager) {
        return req.reject(404, 'No manager profile found for the current user.');
      }

      const managerFilter = [
        { ref: ['manager_ID'] },
        '=',
        { val: manager.ID }
      ];

      if (req.query.SELECT.where) {
        req.query.SELECT.where = [
          '(',
          ...req.query.SELECT.where,
          ')',
          'and',
          ...managerFilter
        ];
      } else {
        req.query.SELECT.where = managerFilter;
      }
    }
  });

  /**
   * GET CurrentUser()
   */
  this.on('CurrentUser', async req => {
    const info = getCurrentUserInfo(req);
    if (!info.userId || info.userId === 'privileged' || info.userId === 'anonymous') {
      return req.reject(401, 'No current user found.');
    }

    const tx = cds.tx(req);
    const userIdLower = (info.userId || '').toLowerCase();
    const employee = await tx.run(
      SELECT.one.from('onboarding.Employee')
        .where('lower(userId) =', userIdLower, 'or lower(employeeId) =', userIdLower)
    );

    if (!employee) {
      const mockRoles = {
        hr: 'HR',
        manager: 'Manager',
        it: 'IT',
        candidate: 'Candidate'
      };
      if (mockRoles[userIdLower]) {
        return {
          userId: userIdLower,
          name: userIdLower.charAt(0).toUpperCase() + userIdLower.slice(1) + ' Mock',
          email: `${userIdLower}@portal.local`
        };
      }
      return req.reject(401, 'No current user found.');
    }

    if (employee.status === 'Inactive') {
      return req.reject(403, 'Your account has been deactivated.');
    }

    return {
      userId: employee.userId || employee.employeeId,
      name: `${employee.firstName} ${employee.lastName}`,
      email: employee.email
    };
  });

  this.on('login', async req => {
    const { employeeId, password } = req.data;
    if (!employeeId || !password) {
      return req.reject(400, 'Employee ID and Password are required.');
    }

    const tx = cds.tx(req);
    const idLower = (employeeId || '').toLowerCase();
    let employee = await tx.run(
      SELECT.one.from('onboarding.Employee')
        .where('lower(employeeId) =', idLower, 'or lower(userId) =', idLower)
    );

    if (!employee) {
      const mockRoles = {
        hr: 'HR',
        manager: 'Manager',
        it: 'IT',
        candidate: 'Candidate'
      };
      if (mockRoles[idLower]) {
        if (password.toLowerCase() !== idLower) {
          return req.reject(401, 'Invalid Employee ID or Password.');
        }
        employee = {
          ID: `mock-${idLower}-id`,
          employeeId: `EMP-${idLower.toUpperCase()}001`,
          firstName: idLower.charAt(0).toUpperCase() + idLower.slice(1),
          lastName: 'Mock',
          email: `${idLower}@portal.local`,
          role: mockRoles[idLower],
          userId: idLower,
          isFirstLogin: false,
          status: 'Active'
        };
      } else {
        return req.reject(401, 'Invalid Employee ID or Password.');
      }
    } else {
      if (employee.password) {
        if (!verifyPassword(password, employee.password)) {
          return req.reject(401, 'Invalid Employee ID or Password.');
        }
      } else {
        // Fallback for CSV-imported users without a set password: password is case-insensitive username/userId or employeeId
        const expectedPass = (employee.userId || employee.employeeId || '').toLowerCase();
        if (password.toLowerCase() !== expectedPass && password.toLowerCase() !== (employee.employeeId || '').toLowerCase()) {
          return req.reject(401, 'Invalid Employee ID or Password.');
        }
      }
    }

    if (employee.status === 'Inactive') {
      return req.reject(403, 'Your account has been deactivated. Please contact an administrator.');
    }

    return {
      success: true,
      message: 'Login successful.',
      employee: {
        ID: employee.ID,
        employeeId: employee.employeeId,
        firstName: employee.firstName,
        lastName: employee.lastName,
        email: employee.email,
        role: employee.role,
        userId: employee.userId,
        isFirstLogin: !!employee.isFirstLogin
      }
    };
  });

  this.on('changePassword', async req => {
    const { employeeId, newPassword } = req.data;
    if (!employeeId || !newPassword) {
      return req.reject(400, 'Employee ID and New Password are required.');
    }

    const tx = cds.tx(req);
    const employee = await tx.run(
      SELECT.one.from('onboarding.Employee')
        .where({ employeeId: employeeId })
    );

    if (!employee) {
      return req.reject(404, 'Employee not found.');
    }

    const hashedPassword = hashPassword(newPassword);
    await tx.run(
      UPDATE('onboarding.Employee')
        .set({ password: hashedPassword, isFirstLogin: false })
        .where({ employeeId: employeeId })
    );

    return {
      success: true,
      message: 'Password changed successfully.'
    };
  });

  this.after('READ', 'Employees', each => {
    if (Array.isArray(each)) {
      each.forEach(emp => {
        delete emp.password;
      });
    } else if (each) {
      delete each.password;
    }
  });

  /**
   * GET UserRoles()
   */
  this.on('UserRoles', async req => {
    return getCurrentUserRoles(req);
  });

  /**
   * GET MyProfile()
   */
  this.on('MyProfile', async req => {
    const employee = await getEmployeeForCurrentUser(req);

    if (!employee) {
      return req.reject(404, 'No employee profile found for the current user.');
    }

    const tx = cds.tx(req);
    if (employee.department_ID) {
      employee.department = await tx.run(SELECT.one.from('onboarding.Department').where({ ID: employee.department_ID }));
    }
    if (employee.designation_code) {
      employee.designation = await tx.run(SELECT.one.from('onboarding.Designation').where({ code: employee.designation_code }));
    }
    if (employee.location_code) {
      employee.location = await tx.run(SELECT.one.from('onboarding.Location').where({ code: employee.location_code }));
    }
    employee.address = await tx.run(SELECT.one.from('onboarding.Address').where({ employee_ID: employee.ID }));
    if (employee.address && employee.address.country_code) {
      employee.address.country = await tx.run(SELECT.one.from('onboarding.Country').where({ code: employee.address.country_code }));
    }
    if (employee.manager_ID) {
      employee.manager = await tx.run(SELECT.one.from('onboarding.Employee').where({ ID: employee.manager_ID }));
    }
    if (employee.assignedHR_ID) {
      employee.assignedHR = await tx.run(SELECT.one.from('onboarding.Employee').where({ ID: employee.assignedHR_ID }));
    }

    return employee;
  });

  /**
   * POST updateMyProfile(...)
   *
   * Candidate self-service profile update.
   * Only allows safe fields from the action contract.
   */
  this.on('updateMyProfile', async req => {
    const tx = cds.tx(req);

    const employee = await getEmployeeForCurrentUser(req);

    if (!employee) {
      return req.reject(404, 'No employee profile found for the current user.');
    }

    const { firstName, lastName, phone } = req.data;

    const updatePayload = {};

    if (firstName !== undefined) {
      updatePayload.firstName = String(firstName).trim();
    }

    if (lastName !== undefined) {
      updatePayload.lastName = String(lastName).trim();
    }

    if (phone !== undefined) {
      updatePayload.phone = String(phone).trim();
    }

    if (Object.keys(updatePayload).length === 0) {
      return employee;
    }

    await tx.run(
      UPDATE(Employees)
        .set(updatePayload)
        .where({ ID: employee.ID })
    );

    return tx.run(
      SELECT.one
        .from(Employees)
        .where({ ID: employee.ID })
    );
  });

  /**
   * GET MyOnboardingStatus()
   */
  this.on('MyOnboardingStatus', async req => {
    const tx = cds.tx(req);

    const employee = await getEmployeeForCurrentUser(req);

    if (!employee) {
      return req.reject(404, 'No employee profile found for the current user.');
    }

    const dbEntities = cds.entities('onboarding');
    const OnboardingProcess = dbEntities.OnboardingProcess;
    const Task = dbEntities.Task;

    let onboardingProcess = null;
    let pendingTask = null;

    if (OnboardingProcess) {
      onboardingProcess = await tx.run(
        SELECT.one
          .from(OnboardingProcess)
          .where({ employee_ID: employee.ID })
      );
    } else {
      LOG.warn('OnboardingProcess entity not found in db/schema.cds');
    }

    if (Task) {
      pendingTask = await tx.run(
        SELECT.one
          .from(Task)
          .where({
            assignedTo_ID: employee.ID,
            status: 'Pending'
          })
          .orderBy('dueDate')
      );
    } else {
      LOG.warn('Task entity not found in db/schema.cds');
    }

    return {
      employeeId: employee.employeeId || employee.ID,
      status: onboardingProcess?.status || employee.status || 'Not Started',
      progress: onboardingProcess?.progress || 0,
      currentStep: pendingTask?.title || 'No pending task',
      pendingWith: pendingTask ? employee.email : '',
      expectedEndDate: pendingTask?.dueDate || null
    };
  });

  /**
   * GET ManagerTeam()
   */
  this.on('ManagerTeam', async req => {
    const tx = cds.tx(req);

    const manager = await getEmployeeForCurrentUser(req);

    if (!manager) {
      return req.reject(404, 'No manager profile found for the current user.');
    }

    return tx.run(
      SELECT
        .from(Employees)
        .where({ manager_ID: manager.ID })
    );
  });

  /**
   * POST activateCandidate(employeeId)
   *
   * Converts candidate to active employee.
   */
  this.on('activateCandidate', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    const employee = await tx.run(
      SELECT.one
        .from(Employees)
        .where({ ID: employeeId })
    );

    if (!employee) {
      return req.reject(404, 'Employee or candidate not found.');
    }

    if (employee.status === 'Active Employee') {
      return {
        success: true,
        message: 'Employee is already active.',
        ID: employeeId
      };
    }

    await tx.run(
      UPDATE(Employees)
        .set({
          status: 'Active Employee',
          role: employee.role === 'Candidate' ? 'Employee' : employee.role
        })
        .where({ ID: employeeId })
    );

    // Dynamic future notification trigger stub
    try {
      LOG.info(`Notification Trigger: Onboarding Completed - Employee: ${employeeId}`);
    } catch (e) {}

    return {
      success: true,
      message: 'Candidate activated successfully.',
      ID: employeeId
    };
  });

  this.on('assignReportingManager', async req => {
    const tx = cds.tx(req);
    const { employeeId, managerId } = req.data;

    if (!employeeId) return req.reject(400, 'employeeId is required.');
    if (!managerId) return req.reject(400, 'managerId is required.');

    const employee = await tx.run(SELECT.one.from(Employees).where({ ID: employeeId }));
    if (!employee) return req.reject(404, 'Employee not found.');

    const manager = await tx.run(SELECT.one.from(Employees).where({ ID: managerId }));
    if (!manager) return req.reject(404, 'Reporting manager not found.');
    if (manager.role !== 'Manager') {
      return req.reject(400, 'Selected employee does not have the Manager role.');
    }

    await tx.run(
      UPDATE(Employees)
        .set({
          manager_ID: managerId,
          status: 'Manager Assigned' // Transitions to Manager Assigned
        })
        .where({ ID: employeeId })
    );

    // Dynamic future notification trigger stub
    try {
      LOG.info(`Notification Trigger: Manager Assigned - Employee: ${employeeId}, Manager: ${managerId}`);
      const userInfo = getCurrentUserInfo(req);
      const actor = await tx.run(SELECT.one.from(Employees).where({ userId: userInfo.userId }));
      const actorName = actor ? `${actor.firstName} ${actor.lastName}` : (userInfo.name || userInfo.userId);
      const actorRole = actor ? actor.role : 'HR';
      const managerName = `${manager.firstName} ${manager.lastName}`;
      const msg = `${actorName} (${actorRole}) has changed your reporting manager. Your new reporting manager is ${managerName}.`;
      if (employee.userId) {
        await sendNotification(
          tx,
          employee.userId,
          'Reporting Manager Updated',
          msg,
          'Onboarding',
          'Employee',
          employee.ID
        );
      }
    } catch (e) {
      LOG.warn('Failed to send manager assigned notification:', e.message);
    }

    return {
      success: true,
      message: `Reporting manager ${manager.firstName} ${manager.lastName} assigned successfully.`,
      ID: employeeId
    };
  });

  /**
   * POST deactivateEmployee(employeeId, reason)
   */
  this.on('deactivateEmployee', async req => {
    const tx = cds.tx(req);
    const { employeeId, reason } = req.data;

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    const employee = await tx.run(
      SELECT.one
        .from(Employees)
        .where({ ID: employeeId })
    );

    if (!employee) {
      return req.reject(404, 'Employee not found.');
    }

    if (employee.status === 'Inactive') {
      return {
        success: true,
        message: 'Employee is already inactive.',
        ID: employeeId
      };
    }

    await tx.run(
      UPDATE(Employees)
        .set({
          status: 'Inactive'
        })
        .where({ ID: employeeId })
    );

    return {
      success: true,
      message: reason
        ? `Employee deactivated successfully. Reason: ${reason}`
        : 'Employee deactivated successfully.',
      ID: employeeId
    };
  });
});
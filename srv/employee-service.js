const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {
  const { Employees } = this.entities;

  const LOG = cds.log('employee-service');

  const ROLE_NAMES = [
    'CandidateRole',
    'HRRole',
    'ManagerRole',
    'ITRole',
    'AuditorRole'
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
          .from(Employees)
          .where({ userId: userInfo.userId })
      );
    }

    if (!employee && userInfo.email) {
      employee = await tx.run(
        SELECT.one
          .from(Employees)
          .where({ email: normalizeEmail(userInfo.email) })
      );
    }

    return employee;
  }

  /**
   * Generates a simple employee id if HR does not provide one.
   * Example: EMP-1723456789012
   */
  function generateEmployeeId() {
    return `EMP-${Date.now()}`;
  }

  /**
   * Adds default values during Employee creation.
   */
  this.before('CREATE', 'Employees', async req => {
    const data = req.data;

    if (!data.employeeId) {
      data.employeeId = generateEmployeeId();
    }

    if (data.email) {
      data.email = normalizeEmail(data.email);
    }

    if (!isValidEmail(data.email)) {
      return req.reject(400, 'Please provide a valid email address.');
    }

    if (!data.status) {
      data.status = 'Draft';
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
    if (hasRole(req, 'HRRole')) {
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
    return getCurrentUserInfo(req);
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

    if (employee.status === 'Active') {
      return {
        success: true,
        message: 'Employee is already active.',
        ID: employeeId
      };
    }

    await tx.run(
      UPDATE(Employees)
        .set({
          status: 'Active',
          role: employee.role === 'Candidate' ? 'Employee' : employee.role
        })
        .where({ ID: employeeId })
    );

    return {
      success: true,
      message: 'Candidate activated successfully.',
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
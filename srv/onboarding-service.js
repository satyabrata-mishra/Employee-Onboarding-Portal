const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {
  const LOG = cds.log('onboarding-service');

  /*
   * IMPORTANT:
   * Use real DB entities from db/schema.cds.
   * Do NOT use this.entities.OnboardingProcesses or this.entities.Tasks
   * for SELECT/INSERT/UPDATE because those are service projections.
   */
  const {
    Employee,
    OnboardingProcess,
    Task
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

  function now() {
    return new Date();
  }

  function addDaysAsDate(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function normalizeEmail(email) {
    return email ? String(email).trim().toLowerCase() : email;
  }

  function calculateProgress(onboarding) {
    let progress = 0;

    if (onboarding.hrCompleted) {
      progress += 30;
    }

    if (onboarding.managerApproved) {
      progress += 35;
    }

    if (onboarding.itCompleted) {
      progress += 35;
    }

    return progress;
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

  async function getOnboardingById(tx, onboardingId) {
    return tx.run(
      SELECT.one
        .from(OnboardingProcess)
        .where({ ID: onboardingId })
    );
  }

  async function getOnboardingByEmployeeId(tx, employeeId) {
    return tx.run(
      SELECT.one
        .from(OnboardingProcess)
        .where({ employee_ID: employeeId })
        .orderBy('createdAt desc')
    );
  }

  async function getTaskById(tx, taskId) {
    return tx.run(
      SELECT.one
        .from(Task)
        .where({ ID: taskId })
    );
  }

  async function updateEmployeeStatus(tx, employeeId, status) {
    return tx.run(
      UPDATE(Employee)
        .set({ status })
        .where({ ID: employeeId })
    );
  }

  async function ensureOnboardingExists(req, tx, onboardingId) {
    if (!onboardingId) {
      return req.reject(400, 'onboardingId is required.');
    }

    const onboarding = await getOnboardingById(tx, onboardingId);

    if (!onboarding) {
      return req.reject(404, 'Onboarding process not found.');
    }

    return onboarding;
  }

  async function createTask(tx, payload) {
    return tx.run(
      INSERT.into(Task).entries(payload)
    );
  }

  function buildChecklistFromTasks(tasks) {
    return tasks.map(task => ({
      taskId: task.ID,
      title: task.title,
      description: task.description,
      status: task.status,
      dueDate: task.dueDate,
      mandatory: true
    }));
  }

  /*
   * ------------------------------------------------------------------
   * Explicit READ handlers
   * ------------------------------------------------------------------
   * These prevent CAP from accidentally trying to read:
   * ONBOARDINGSERVICE_ONBOARDINGPROCESSES
   *
   * Instead we always read from:
   * onboarding.OnboardingProcess
   * onboarding.Task
   */

  this.on('READ', 'OnboardingProcesses', async req => {
    const tx = cds.tx(req);

    if (req.data && req.data.ID) {
      return tx.run(
        SELECT.one
          .from(OnboardingProcess)
          .where({ ID: req.data.ID })
      );
    }

    if (hasRole(req, 'HRRole') || hasRole(req, 'ITRole')) {
      return tx.run(
        SELECT
          .from(OnboardingProcess)
          .orderBy('createdAt desc')
      );
    }

    if (hasRole(req, 'ManagerRole')) {
      const manager = await getEmployeeForCurrentUser(req);

      if (!manager) {
        return [];
      }

      const teamMembers = await tx.run(
        SELECT
          .from(Employee)
          .columns('ID')
          .where({ manager_ID: manager.ID })
      );

      const teamIds = teamMembers.map(member => member.ID);

      if (teamIds.length === 0) {
        return [];
      }

      return tx.run(
        SELECT
          .from(OnboardingProcess)
          .where({ employee_ID: { in: teamIds } })
          .orderBy('createdAt desc')
      );
    }

    if (hasRole(req, 'CandidateRole')) {
      const employee = await getEmployeeForCurrentUser(req);

      if (!employee) {
        return [];
      }

      return tx.run(
        SELECT
          .from(OnboardingProcess)
          .where({ employee_ID: employee.ID })
          .orderBy('createdAt desc')
      );
    }

    return [];
  });

  this.on('READ', 'Tasks', async req => {
    const tx = cds.tx(req);

    if (req.data && req.data.ID) {
      return tx.run(
        SELECT.one
          .from(Task)
          .where({ ID: req.data.ID })
      );
    }

    if (hasRole(req, 'HRRole')) {
      return tx.run(
        SELECT
          .from(Task)
          .orderBy('dueDate asc')
      );
    }

    const employee = await getEmployeeForCurrentUser(req);

    if (!employee) {
      return [];
    }

    return tx.run(
      SELECT
        .from(Task)
        .where({ assignedTo_ID: employee.ID })
        .orderBy('dueDate asc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * Function handlers
   * ------------------------------------------------------------------
   */

  this.on('MyTasks', async req => {
    const tx = cds.tx(req);
    const employee = await getEmployeeForCurrentUser(req);

    if (!employee) {
      return [];
    }

    return tx.run(
      SELECT
        .from(Task)
        .where({ assignedTo_ID: employee.ID })
        .orderBy('dueDate asc')
    );
  });

  this.on('OnboardingTimeline', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    const onboarding = await getOnboardingByEmployeeId(tx, employeeId);

    if (!onboarding) {
      return [];
    }

    return [
      {
        stepName: 'Onboarding Started',
        status: onboarding.startDate ? 'Completed' : 'Pending',
        completedBy: onboarding.startDate ? 'HR' : '',
        completedAt: onboarding.startDate || null,
        remarks: 'Onboarding process initiated.'
      },
      {
        stepName: 'HR Step',
        status: onboarding.hrCompleted ? 'Completed' : 'Pending',
        completedBy: onboarding.hrCompleted ? 'HR' : '',
        completedAt: null,
        remarks: onboarding.hrCompleted
          ? 'HR step completed.'
          : 'Awaiting HR completion.'
      },
      {
        stepName: 'Manager Approval',
        status: onboarding.managerApproved ? 'Completed' : 'Pending',
        completedBy: onboarding.managerApproved ? 'Manager' : '',
        completedAt: null,
        remarks: onboarding.managerApproved
          ? 'Manager approval completed.'
          : 'Awaiting manager approval.'
      },
      {
        stepName: 'IT Setup',
        status: onboarding.itCompleted ? 'Completed' : 'Pending',
        completedBy: onboarding.itCompleted ? 'IT' : '',
        completedAt: null,
        remarks: onboarding.itCompleted
          ? 'IT setup completed.'
          : 'Awaiting IT setup completion.'
      },
      {
        stepName: 'Onboarding Completed',
        status: onboarding.status === 'Completed' ? 'Completed' : 'Pending',
        completedBy: onboarding.status === 'Completed' ? 'HR' : '',
        completedAt: onboarding.endDate || null,
        remarks: onboarding.status === 'Completed'
          ? 'Onboarding completed.'
          : 'Onboarding is still in progress.'
      }
    ];
  });

  this.on('OnboardingChecklist', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    const onboarding = await getOnboardingByEmployeeId(tx, employeeId);

    if (!onboarding) {
      return [];
    }

    const tasks = await tx.run(
      SELECT
        .from(Task)
        .where({ onboarding_ID: onboarding.ID })
        .orderBy('dueDate asc')
    );

    return buildChecklistFromTasks(tasks);
  });

  /*
   * ------------------------------------------------------------------
   * Action handlers
   * ------------------------------------------------------------------
   */

  this.on('startOnboarding', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;
    const userInfo = getCurrentUserInfo(req);

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    const employee = await getEmployeeById(tx, employeeId);

    if (!employee) {
      return req.reject(404, 'Employee or candidate not found.');
    }

    const existing = await getOnboardingByEmployeeId(tx, employeeId);

    if (existing && existing.status !== 'Cancelled') {
      return req.reject(409, 'Onboarding is already started for this employee.');
    }

    const onboardingId = cds.utils.uuid();

    await tx.run(
      INSERT.into(OnboardingProcess).entries({
        ID: onboardingId,
        employee_ID: employeeId,
        status: 'Initiated',
        progress: 10,
        hrCompleted: false,
        managerApproved: false,
        itCompleted: false,
        startDate: now()
      })
    );

    await updateEmployeeStatus(tx, employeeId, 'Onboarding');

    await createTask(tx, {
      ID: cds.utils.uuid(),
      title: 'Complete Candidate Profile',
      description: 'Candidate must complete personal profile details.',
      status: 'Pending',
      dueDate: addDaysAsDate(3),
      assignedTo_ID: employeeId,
      taskType: 'ProfileUpdate',
      onboarding_ID: onboardingId
    });

    await createTask(tx, {
      ID: cds.utils.uuid(),
      title: 'Upload Required Documents',
      description: 'Candidate must upload resume, ID proof, and required certificates.',
      status: 'Pending',
      dueDate: addDaysAsDate(5),
      assignedTo_ID: employeeId,
      taskType: 'DocumentUpload',
      onboarding_ID: onboardingId
    });

    LOG.info(`Onboarding started by ${userInfo.userId} for employee ${employeeId}`);

    return {
      success: true,
      message: 'Onboarding started successfully.',
      ID: onboardingId
    };
  });

  this.on('completeHRStep', async req => {
    const tx = cds.tx(req);
    const { onboardingId } = req.data;

    const onboarding = await ensureOnboardingExists(req, tx, onboardingId);

    if (onboarding.status === 'Cancelled') {
      return req.reject(400, 'Cancelled onboarding cannot be updated.');
    }

    const updated = {
      hrCompleted: true,
      status: 'InProgress'
    };

    updated.progress = calculateProgress({
      ...onboarding,
      ...updated
    });

    await tx.run(
      UPDATE(OnboardingProcess)
        .set(updated)
        .where({ ID: onboardingId })
    );

    return {
      success: true,
      message: 'HR step completed successfully.',
      ID: onboardingId
    };
  });

  this.on('approveManagerStep', async req => {
    const tx = cds.tx(req);
    const { onboardingId, comments } = req.data;

    const onboarding = await ensureOnboardingExists(req, tx, onboardingId);

    if (onboarding.status === 'Cancelled') {
      return req.reject(400, 'Cancelled onboarding cannot be approved.');
    }

    const updated = {
      managerApproved: true,
      status: 'InProgress'
    };

    updated.progress = calculateProgress({
      ...onboarding,
      ...updated
    });

    await tx.run(
      UPDATE(OnboardingProcess)
        .set(updated)
        .where({ ID: onboardingId })
    );

    return {
      success: true,
      message: comments
        ? `Manager step approved successfully. Comments: ${comments}`
        : 'Manager step approved successfully.',
      ID: onboardingId
    };
  });

  this.on('completeITStep', async req => {
    const tx = cds.tx(req);
    const { onboardingId } = req.data;

    const onboarding = await ensureOnboardingExists(req, tx, onboardingId);

    if (onboarding.status === 'Cancelled') {
      return req.reject(400, 'Cancelled onboarding cannot be updated.');
    }

    const updated = {
      itCompleted: true,
      status: 'InProgress'
    };

    updated.progress = calculateProgress({
      ...onboarding,
      ...updated
    });

    await tx.run(
      UPDATE(OnboardingProcess)
        .set(updated)
        .where({ ID: onboardingId })
    );

    return {
      success: true,
      message: 'IT step completed successfully.',
      ID: onboardingId
    };
  });

  this.on('completeOnboarding', async req => {
    const tx = cds.tx(req);
    const { onboardingId } = req.data;

    const onboarding = await ensureOnboardingExists(req, tx, onboardingId);

    if (onboarding.status === 'Cancelled') {
      return req.reject(400, 'Cancelled onboarding cannot be completed.');
    }

    if (!onboarding.hrCompleted || !onboarding.managerApproved || !onboarding.itCompleted) {
      return req.reject(
        400,
        'Cannot complete onboarding until HR, Manager, and IT steps are completed.'
      );
    }

    await tx.run(
      UPDATE(OnboardingProcess)
        .set({
          status: 'Completed',
          progress: 100,
          endDate: now()
        })
        .where({ ID: onboardingId })
    );

    if (onboarding.employee_ID) {
      await updateEmployeeStatus(tx, onboarding.employee_ID, 'Active');
    }

    return {
      success: true,
      message: 'Onboarding completed successfully.',
      ID: onboardingId
    };
  });

  this.on('completeTask', async req => {
    const tx = cds.tx(req);
    const { taskId, comments } = req.data;
    const userInfo = getCurrentUserInfo(req);

    if (!taskId) {
      return req.reject(400, 'taskId is required.');
    }

    const task = await getTaskById(tx, taskId);

    if (!task) {
      return req.reject(404, 'Task not found.');
    }

    if (task.status === 'Completed') {
      return {
        success: true,
        message: 'Task is already completed.',
        ID: taskId
      };
    }

    await tx.run(
      UPDATE(Task)
        .set({
          status: 'Completed',
          completedAt: now(),
          completedBy: userInfo.userId,
          comments: comments || null
        })
        .where({ ID: taskId })
    );

    return {
      success: true,
      message: 'Task completed successfully.',
      ID: taskId
    };
  });

  this.on('reopenOnboardingStep', async req => {
    const tx = cds.tx(req);
    const { onboardingId, stepName, reason } = req.data;

    const onboarding = await ensureOnboardingExists(req, tx, onboardingId);

    if (onboarding.status === 'Cancelled') {
      return req.reject(400, 'Cancelled onboarding cannot be reopened.');
    }

    const normalizedStep = String(stepName || '').trim().toLowerCase();

    const updatePayload = {
      status: 'InProgress'
    };

    if (normalizedStep.includes('hr')) {
      updatePayload.hrCompleted = false;
    } else if (normalizedStep.includes('manager')) {
      updatePayload.managerApproved = false;
    } else if (normalizedStep.includes('it')) {
      updatePayload.itCompleted = false;
    } else {
      return req.reject(400, 'Invalid stepName. Use HR, Manager, or IT.');
    }

    updatePayload.progress = calculateProgress({
      ...onboarding,
      ...updatePayload
    });

    await tx.run(
      UPDATE(OnboardingProcess)
        .set(updatePayload)
        .where({ ID: onboardingId })
    );

    return {
      success: true,
      message: reason
        ? `Onboarding step reopened successfully. Reason: ${reason}`
        : 'Onboarding step reopened successfully.',
      ID: onboardingId
    };
  });

  this.on('cancelOnboarding', async req => {
    const tx = cds.tx(req);
    const { onboardingId, reason } = req.data;

    const onboarding = await ensureOnboardingExists(req, tx, onboardingId);

    if (onboarding.status === 'Cancelled') {
      return {
        success: true,
        message: 'Onboarding is already cancelled.',
        ID: onboardingId
      };
    }

    await tx.run(
      UPDATE(OnboardingProcess)
        .set({
          status: 'Cancelled',
          endDate: now()
        })
        .where({ ID: onboardingId })
    );

    await tx.run(
      UPDATE(Task)
        .set({
          status: 'Cancelled',
          comments: reason || 'Onboarding cancelled.'
        })
        .where({
          onboarding_ID: onboardingId,
          status: 'Pending'
        })
    );

    if (onboarding.employee_ID) {
      await updateEmployeeStatus(tx, onboarding.employee_ID, 'Onboarding Cancelled');
    }

    return {
      success: true,
      message: reason
        ? `Onboarding cancelled successfully. Reason: ${reason}`
        : 'Onboarding cancelled successfully.',
      ID: onboardingId
    };
  });

  this.on('assignOnboardingTask', async req => {
    const tx = cds.tx(req);

    const {
      onboardingId,
      employeeId,
      title,
      description,
      dueDate,
      taskType
    } = req.data;

    if (!onboardingId) {
      return req.reject(400, 'onboardingId is required.');
    }

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    if (!title) {
      return req.reject(400, 'title is required.');
    }

    const onboarding = await ensureOnboardingExists(req, tx, onboardingId);

    if (onboarding.status === 'Cancelled') {
      return req.reject(400, 'Cannot assign task to cancelled onboarding.');
    }

    const employee = await getEmployeeById(tx, employeeId);

    if (!employee) {
      return req.reject(404, 'Task assignee employee not found.');
    }

    const taskId = cds.utils.uuid();

    await createTask(tx, {
      ID: taskId,
      title: String(title).trim(),
      description: description || '',
      status: 'Pending',
      dueDate: dueDate || addDaysAsDate(3),
      assignedTo_ID: employeeId,
      taskType: taskType || 'General',
      onboarding_ID: onboardingId
    });

    return {
      success: true,
      message: 'Onboarding task assigned successfully.',
      ID: taskId
    };
  });
});
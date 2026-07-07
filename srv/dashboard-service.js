const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {
  const LOG = cds.log('dashboard-service');

  const {
    Employee,
    OnboardingProcess,
    Task,
    Document,
    Asset,
    AssetAllocation,
    Approval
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

  function normalizeEmail(email) {
    return email ? String(email).trim().toLowerCase() : email;
  }

  function startOfMonthDateOnly() {
    const date = new Date();
    date.setDate(1);
    date.setHours(0, 0, 0, 0);
    return date.toISOString().slice(0, 10);
  }

  function endOfMonthDateOnly() {
    const date = new Date();
    date.setMonth(date.getMonth() + 1);
    date.setDate(0);
    date.setHours(23, 59, 59, 999);
    return date.toISOString().slice(0, 10);
  }

  function startOfMonthTimestamp() {
    const date = new Date();
    date.setDate(1);
    date.setHours(0, 0, 0, 0);
    return date;
  }

  function startOfTodayTimestamp() {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
  }

  async function count(tx, entity, where) {
    const query = SELECT.one
      .from(entity)
      .columns({
        func: 'count',
        args: [{ val: 1 }],
        as: 'count'
      });

    if (where) {
      query.where(where);
    }

    const result = await tx.run(query);
    return Number(result?.count || 0);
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

  async function getTeamMemberIds(tx, managerId) {
    const teamMembers = await tx.run(
      SELECT
        .from(Employee)
        .columns('ID')
        .where({ manager_ID: managerId })
    );

    return teamMembers.map(member => member.ID);
  }

  async function getLatestOnboardingForEmployee(tx, employeeId) {
    return tx.run(
      SELECT.one
        .from(OnboardingProcess)
        .where({ employee_ID: employeeId })
        .orderBy('createdAt desc')
    );
  }

  async function calculateAverageOnboardingDays(tx) {
    const completedProcesses = await tx.run(
      SELECT
        .from(OnboardingProcess)
        .columns('startDate', 'endDate')
        .where({ status: 'Completed' })
    );

    const durations = completedProcesses
      .filter(process => process.startDate && process.endDate)
      .map(process => {
        const start = new Date(process.startDate);
        const end = new Date(process.endDate);
        const diffMs = end.getTime() - start.getTime();
        return diffMs / (1000 * 60 * 60 * 24);
      })
      .filter(days => !Number.isNaN(days) && days >= 0);

    if (durations.length === 0) {
      return 0;
    }

    const totalDays = durations.reduce((sum, days) => sum + days, 0);
    return Number((totalDays / durations.length).toFixed(2));
  }

  this.on('CandidateDashboard', async req => {
    const tx = cds.tx(req);

    const employee = await getEmployeeForCurrentUser(req);

    if (!employee) {
      return req.reject(404, 'No candidate profile found for current user.');
    }

    const onboarding = await getLatestOnboardingForEmployee(tx, employee.ID);

    const pendingTasks = await count(tx, Task, {
      assignedTo_ID: employee.ID,
      status: 'Pending'
    });

    const uploadedDocuments = await count(tx, Document, {
      employee_ID: employee.ID
    });

    const verifiedDocuments = await count(tx, Document, {
      employee_ID: employee.ID,
      status: 'Verified'
    });

    const pendingDocuments = await count(tx, Document, [
      { ref: ['employee_ID'] },
      '=',
      { val: employee.ID },
      'and',
      { ref: ['status'] },
      'in',
      {
        list: [
          { val: 'Uploaded' },
          { val: 'UnderReview' },
          { val: 'ReuploadRequired' }
        ]
      }
    ]);

    const allocatedAssets = await count(tx, AssetAllocation, {
      employee_ID: employee.ID,
      status: 'Allocated'
    });

    let managerInfo = null;
    if (employee.manager_ID) {
      const manager = await tx.run(
        SELECT.one.from(Employee, employee.manager_ID).columns(
          'firstName',
          'lastName',
          'employeeId',
          'email',
          'phone',
          'department_ID',
          'designation_code'
        )
      );
      if (manager) {
        let deptName = 'None';
        let desigName = 'None';
        if (manager.department_ID) {
          const dept = await tx.run(SELECT.one.from('onboarding.Department').where({ ID: manager.department_ID }).columns('name'));
          if (dept) deptName = dept.name;
        }
        if (manager.designation_code) {
          const desig = await tx.run(SELECT.one.from('onboarding.Designation').where({ code: manager.designation_code }).columns('name'));
          if (desig) desigName = desig.name;
        }
        managerInfo = {
          name: `${manager.firstName || ''} ${manager.lastName || ''}`.trim(),
          employeeId: manager.employeeId,
          email: manager.email,
          phone: manager.phone,
          department: deptName,
          designation: desigName
        };
      }
    }

    return {
      employeeId: employee.ID,
      employeeName: `${employee.firstName || ''} ${employee.lastName || ''}`.trim(),
      onboardingStatus: onboarding?.status || employee.status || 'Not Started',
      onboardingProgress: onboarding?.progress || 0,
      pendingTasks,
      uploadedDocuments,
      verifiedDocuments,
      pendingDocuments,
      allocatedAssets,
      manager: managerInfo
    };
  });

  this.on('HRDashboard', async req => {
    const tx = cds.tx(req);

    const monthStart = startOfMonthDateOnly();
    const monthEnd = endOfMonthDateOnly();

    const totalCandidates = await count(tx, Employee, {
      role: 'Candidate'
    });

    const onboardingInProgress = await count(tx, OnboardingProcess, [
      { ref: ['status'] },
      'in',
      {
        list: [
          { val: 'Initiated' },
          { val: 'InProgress' }
        ]
      }
    ]);

    const onboardingCompleted = await count(tx, OnboardingProcess, {
      status: 'Completed'
    });

    const documentsPendingVerification = await count(tx, Document, [
      { ref: ['status'] },
      'in',
      {
        list: [
          { val: 'Uploaded' },
          { val: 'UnderReview' },
          { val: 'ReuploadRequired' }
        ]
      }
    ]);

    const joiningThisMonth = await count(tx, Employee, [
      { ref: ['dateOfJoining'] },
      '>=',
      { val: monthStart },
      'and',
      { ref: ['dateOfJoining'] },
      '<=',
      { val: monthEnd }
    ]);

    const pendingManagerApprovals = await count(tx, Approval, {
      status: 'Pending'
    });

    return {
      totalCandidates,
      onboardingInProgress,
      onboardingCompleted,
      documentsPendingVerification,
      joiningThisMonth,
      pendingManagerApprovals
    };
  });

  this.on('ManagerDashboard', async req => {
    const tx = cds.tx(req);

    const manager = await getEmployeeForCurrentUser(req);

    if (!manager) {
      return req.reject(404, 'No manager profile found for current user.');
    }

    const teamIds = await getTeamMemberIds(tx, manager.ID);
    const teamSize = teamIds.length;

    let onboardingInTeam = 0;

    if (teamIds.length > 0) {
      onboardingInTeam = await count(tx, OnboardingProcess, [
        { ref: ['employee_ID'] },
        'in',
        { list: teamIds.map(id => ({ val: id })) },
        'and',
        { ref: ['status'] },
        'in',
        {
          list: [
            { val: 'Initiated' },
            { val: 'InProgress' }
          ]
        }
      ]);
    }

    const pendingApprovals = await count(tx, Approval, [
      '(',
      { ref: ['approvedBy_ID'] },
      '=',
      { val: manager.ID },
      'or',
      { ref: ['delegatedTo_ID'] },
      '=',
      { val: manager.ID },
      ')',
      'and',
      { ref: ['status'] },
      '=',
      { val: 'Pending' }
    ]);

    const approvedThisMonth = await count(tx, Approval, [
      '(',
      { ref: ['approvedBy_ID'] },
      '=',
      { val: manager.ID },
      'or',
      { ref: ['delegatedTo_ID'] },
      '=',
      { val: manager.ID },
      ')',
      'and',
      { ref: ['status'] },
      '=',
      { val: 'Approved' },
      'and',
      { ref: ['decisionDate'] },
      '>=',
      { val: startOfMonthTimestamp() }
    ]);

    return {
      teamSize,
      pendingApprovals,
      onboardingInTeam,
      approvedThisMonth
    };
  });

  this.on('ITDashboard', async req => {
    const tx = cds.tx(req);

    const totalAssets = await count(tx, Asset);

    const availableAssets = await count(tx, Asset, {
      status: 'Available'
    });

    const allocatedAssets = await count(tx, Asset, {
      status: 'Allocated'
    });

    const assetsUnderRepair = await count(tx, Asset, {
      status: 'Repair'
    });

    const pendingAssetAllocations = await count(tx, Task, {
      taskType: 'AssetAllocation',
      status: 'Pending'
    });

    return {
      totalAssets,
      availableAssets,
      allocatedAssets,
      assetsUnderRepair,
      pendingAssetAllocations
    };
  });

  this.on('DashboardSummary', async req => {
    const tx = cds.tx(req);

    const totalEmployees = await count(tx, Employee);

    const activeEmployees = await count(tx, Employee, {
      status: 'Active'
    });

    const onboardingPending = await count(tx, OnboardingProcess, [
      { ref: ['status'] },
      'in',
      {
        list: [
          { val: 'Initiated' },
          { val: 'InProgress' }
        ]
      }
    ]);

    const onboardingCompleted = await count(tx, OnboardingProcess, {
      status: 'Completed'
    });

    const assetsAvailable = await count(tx, Asset, {
      status: 'Available'
    });

    const assetsAllocated = await count(tx, Asset, {
      status: 'Allocated'
    });

    const pendingApprovals = await count(tx, Approval, {
      status: 'Pending'
    });

    const pendingDocuments = await count(tx, Document, [
      { ref: ['status'] },
      'in',
      {
        list: [
          { val: 'Uploaded' },
          { val: 'UnderReview' },
          { val: 'ReuploadRequired' }
        ]
      }
    ]);

    const totalManagers = await count(tx, Employee, { role: 'Manager' });
    const totalHR = await count(tx, Employee, { role: 'HR' });
    const totalIT = await count(tx, Employee, { role: 'IT' });
    const totalCandidates = await count(tx, Employee, { role: 'Candidate' });
    const totalAssets = await count(tx, Asset);
    const monthStart = startOfMonthDateOnly();
    const monthEnd = endOfMonthDateOnly();
    const employeesAddedThisMonth = await count(tx, Employee, [
      { ref: ['dateOfJoining'] },
      '>=',
      { val: monthStart },
      'and',
      { ref: ['dateOfJoining'] },
      '<=',
      { val: monthEnd }
    ]);

    return {
      totalEmployees,
      activeEmployees,
      onboardingPending,
      onboardingCompleted,
      assetsAvailable,
      assetsAllocated,
      pendingApprovals,
      pendingDocuments,
      totalManagers,
      totalHR,
      totalIT,
      totalCandidates,
      totalAssets,
      employeesAddedThisMonth
    };
  });

  this.on('OnboardingStats', async req => {
    const tx = cds.tx(req);

    const initiated = await count(tx, OnboardingProcess, {
      status: 'Initiated'
    });

    const inProgress = await count(tx, OnboardingProcess, {
      status: 'InProgress'
    });

    const completed = await count(tx, OnboardingProcess, {
      status: 'Completed'
    });

    const cancelled = await count(tx, OnboardingProcess, {
      status: 'Cancelled'
    });

    const averageDays = await calculateAverageOnboardingDays(tx);

    return {
      initiated,
      inProgress,
      completed,
      cancelled,
      averageDays
    };
  });

  this.on('AssetStats', async req => {
    const tx = cds.tx(req);

    const total = await count(tx, Asset);

    const available = await count(tx, Asset, {
      status: 'Available'
    });

    const allocated = await count(tx, Asset, {
      status: 'Allocated'
    });

    const reserved = await count(tx, Asset, {
      status: 'Reserved'
    });

    const repair = await count(tx, Asset, {
      status: 'Repair'
    });

    const lost = await count(tx, Asset, {
      status: 'Lost'
    });

    return {
      total,
      available,
      allocated,
      reserved,
      repair,
      lost
    };
  });

  this.on('ApprovalStats', async req => {
    const tx = cds.tx(req);

    const pending = await count(tx, Approval, {
      status: 'Pending'
    });

    const approved = await count(tx, Approval, {
      status: 'Approved'
    });

    const rejected = await count(tx, Approval, {
      status: 'Rejected'
    });

    const overdue = await count(tx, Approval, [
      { ref: ['status'] },
      '=',
      { val: 'Pending' },
      'and',
      { ref: ['requestDate'] },
      '<',
      { val: startOfTodayTimestamp() }
    ]);

    return {
      pending,
      approved,
      rejected,
      overdue
    };
  });

  LOG.info('DashboardService initialized successfully.');
});
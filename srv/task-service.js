const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {
  const LOG = cds.log('task-service');

  /*
   * IMPORTANT:
   * Use real DB entities from db/schema.cds for SELECT/INSERT/UPDATE.
   * Do NOT use this.entities.Tasks for DB operations, because that is a service projection.
   */
  const {
    Employee,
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

  function normalizeEmail(email) {
    return email ? String(email).trim().toLowerCase() : email;
  }

  function now() {
    return new Date();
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

  async function getTaskById(tx, taskId) {
    return tx.run(
      SELECT.one
        .from(Task)
        .where({ ID: taskId })
    );
  }

  function appendComment(existingComments, userInfo, newComment) {
    const safeComment = String(newComment || '').trim();

    if (!safeComment) {
      return existingComments || null;
    }

    const timestamp = new Date().toISOString();
    const line = `[${timestamp}] ${userInfo.userId}: ${safeComment}`;

    if (!existingComments) {
      return line;
    }

    return `${existingComments}\n${line}`;
  }

  async function ensureTaskExists(req, tx, taskId) {
    if (!taskId) {
      return req.reject(400, 'taskId is required.');
    }

    const task = await getTaskById(tx, taskId);

    if (!task) {
      return req.reject(404, 'Task not found.');
    }

    return task;
  }

  async function ensureCurrentUserCanAccessTask(req, task) {
    if (hasRole(req, 'HRRole')) {
      return true;
    }

    const employee = await getEmployeeForCurrentUser(req);

    if (!employee) {
      return req.reject(403, 'No employee profile found for current user.');
    }

    if (task.assignedTo_ID !== employee.ID) {
      return req.reject(403, 'You are not authorized to access this task.');
    }

    return true;
  }

  /*
   * ------------------------------------------------------------------
   * Explicit READ handler
   * ------------------------------------------------------------------
   * This avoids CAP/HANA trying to read TASKSERVICE_TASKS as a physical table.
   * We always read from the real DB entity: onboarding.Task.
   */

  this.on('READ', 'Tasks', async req => {
    const tx = cds.tx(req);

    /*
     * Single task read:
     * /Tasks(ID)
     */
    if (req.data && req.data.ID) {
      const task = await tx.run(
        SELECT.one
          .from(Task)
          .where({ ID: req.data.ID })
      );

      if (!task) {
        return null;
      }

      if (!hasRole(req, 'HRRole')) {
        await ensureCurrentUserCanAccessTask(req, task);
      }

      return task;
    }

    /*
     * HR can see all tasks.
     */
    if (hasRole(req, 'HRRole')) {
      return tx.run(
        SELECT
          .from(Task)
          .orderBy('dueDate asc')
      );
    }

    /*
     * Non-HR users see only their own assigned tasks.
     */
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
   * MyTasks()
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

  /*
   * ------------------------------------------------------------------
   * completeTask(taskId, comments)
   * ------------------------------------------------------------------
   */

  this.on('completeTask', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    const {
      taskId,
      comments
    } = req.data;

    const task = await ensureTaskExists(req, tx, taskId);

    await ensureCurrentUserCanAccessTask(req, task);

    if (task.status === 'Completed') {
      return {
        success: true,
        message: 'Task is already completed.',
        ID: taskId
      };
    }

    if (task.status === 'Cancelled') {
      return req.reject(400, 'Cancelled task cannot be completed.');
    }

    const updatedComments = comments
      ? appendComment(task.comments, userInfo, comments)
      : task.comments;

    await tx.run(
      UPDATE(Task)
        .set({
          status: 'Completed',
          completedAt: now(),
          completedBy: userInfo.userId,
          comments: updatedComments || null
        })
        .where({ ID: taskId })
    );

    LOG.info(`Task ${taskId} completed by ${userInfo.userId}`);

    return {
      success: true,
      message: 'Task completed successfully.',
      ID: taskId
    };
  });

  /*
   * ------------------------------------------------------------------
   * reassignTask(taskId, newAssigneeId, reason)
   * ------------------------------------------------------------------
   */

  this.on('reassignTask', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    const {
      taskId,
      newAssigneeId,
      reason
    } = req.data;

    const task = await ensureTaskExists(req, tx, taskId);

    if (!newAssigneeId) {
      return req.reject(400, 'newAssigneeId is required.');
    }

    if (task.status === 'Completed') {
      return req.reject(400, 'Completed task cannot be reassigned.');
    }

    if (task.status === 'Cancelled') {
      return req.reject(400, 'Cancelled task cannot be reassigned.');
    }

    /*
     * Manager can reassign only own assigned tasks/team tasks.
     * For now:
     * - HR can reassign any task.
     * - Manager can reassign only tasks assigned to themselves.
     */
    if (!hasRole(req, 'HRRole')) {
      await ensureCurrentUserCanAccessTask(req, task);
    }

    const newAssignee = await getEmployeeById(tx, newAssigneeId);

    if (!newAssignee) {
      return req.reject(404, 'New assignee employee not found.');
    }

    const reassignmentComment = reason
      ? `Task reassigned to ${newAssignee.email || newAssignee.employeeId || newAssigneeId}. Reason: ${reason}`
      : `Task reassigned to ${newAssignee.email || newAssignee.employeeId || newAssigneeId}.`;

    const updatedComments = appendComment(
      task.comments,
      userInfo,
      reassignmentComment
    );

    await tx.run(
      UPDATE(Task)
        .set({
          assignedTo_ID: newAssigneeId,
          comments: updatedComments
        })
        .where({ ID: taskId })
    );

    LOG.info(`Task ${taskId} reassigned by ${userInfo.userId} to ${newAssigneeId}`);

    return {
      success: true,
      message: 'Task reassigned successfully.',
      ID: taskId
    };
  });

  /*
   * ------------------------------------------------------------------
   * addTaskComment(taskId, comment)
   * ------------------------------------------------------------------
   */

  this.on('addTaskComment', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    const {
      taskId,
      comment
    } = req.data;

    const task = await ensureTaskExists(req, tx, taskId);

    await ensureCurrentUserCanAccessTask(req, task);

    if (!comment || !String(comment).trim()) {
      return req.reject(400, 'comment is required.');
    }

    const updatedComments = appendComment(
      task.comments,
      userInfo,
      comment
    );

    await tx.run(
      UPDATE(Task)
        .set({
          comments: updatedComments
        })
        .where({ ID: taskId })
    );

    LOG.info(`Comment added to task ${taskId} by ${userInfo.userId}`);

    return {
      success: true,
      message: 'Task comment added successfully.',
      ID: taskId
    };
  });
});
const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {
  const LOG = cds.log('approval-service');

  /*
   * IMPORTANT:
   * Use real DB entities from db/schema.cds.
   * Do NOT use this.entities.Approvals for DB operations.
   */
  const {
    Employee,
    Approval,
    Document,
    Notification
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

  function normalizeApprovalType(type) {
    const value = String(type || '').trim();

    if (!value) {
      return 'Onboarding';
    }

    return value;
  }

  function appendComment(existingComments, userInfo, newComment) {
    const safeComment = String(newComment || '').trim();
    if (!safeComment) return existingComments || null;
    const timestamp = new Date().toISOString();
    const line = `[${timestamp}] ${userInfo.userId}: ${safeComment}`;
    if (!existingComments) return line;
    return `${existingComments}\n${line}`;
  }

  /**
   * Fire-and-forget notification helper for DocumentApproval decisions.
   */
  async function sendDocApprovalNotification(recipientId, title, message, relatedEntityId) {
    if (!recipientId) return;
    try {
      const sysTx = cds.tx({ user: new cds.User.Privileged() });
      await sysTx.run(
        INSERT.into(Notification).entries({
          ID: cds.utils.uuid(),
          recipientId,
          title,
          message,
          type: 'Approval',
          priority: 'High',
          status: 'Unread',
          relatedEntity: 'Approval',
          relatedEntityId: relatedEntityId || '',
          createdAt: new Date()
        })
      );
      await sysTx.commit();
    } catch (err) {
      LOG.warn('Failed to send approval notification:', err.message);
    }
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

  async function getApprovalById(tx, approvalId) {
    return tx.run(
      SELECT.one
        .from(Approval)
        .where({ ID: approvalId })
    );
  }

  async function ensureApprovalExists(req, tx, approvalId) {
    if (!approvalId) {
      return req.reject(400, 'approvalId is required.');
    }

    const approval = await getApprovalById(tx, approvalId);

    if (!approval) {
      return req.reject(404, 'Approval request not found.');
    }

    return approval;
  }

  async function ensureCurrentManagerCanAct(req, approval) {
    if (hasRole(req, 'HRRole')) {
      return true;
    }

    const currentEmployee = await getEmployeeForCurrentUser(req);

    if (!currentEmployee) {
      return req.reject(403, 'No employee profile found for current user.');
    }

    const isAssignedApprover = approval.approvedBy_ID === currentEmployee.ID;
    const isDelegatedApprover = approval.delegatedTo_ID === currentEmployee.ID;

    if (!isAssignedApprover && !isDelegatedApprover) {
      return req.reject(403, 'You are not authorized to act on this approval.');
    }

    return true;
  }

  function validateApprovalStatusForDecision(req, approval) {
    if (approval.status === 'Approved') {
      return req.reject(400, 'Approval request is already approved.');
    }

    if (approval.status === 'Rejected') {
      return req.reject(400, 'Approval request is already rejected.');
    }
  }

  /*
   * ------------------------------------------------------------------
   * Explicit READ handler
   * ------------------------------------------------------------------
   * Prevents CAP/HANA from trying to read:
   * APPROVALSERVICE_APPROVALS
   *
   * Always reads real DB entity:
   * onboarding.Approval
   */

  this.on('READ', 'Approvals', async req => {
    const tx = cds.tx(req);

    /*
     * Single approval read:
     * /Approvals(ID)
     */
    if (req.data && req.data.ID) {
      const approval = await tx.run(
        SELECT.one
          .from(Approval)
          .where({ ID: req.data.ID })
      );

      if (!approval) {
        return null;
      }

      if (!hasRole(req, 'HRRole')) {
        await ensureCurrentManagerCanAct(req, approval);
      }

      return approval;
    }

    /*
     * HR can read all approvals.
     */
    if (hasRole(req, 'HRRole')) {
      return tx.run(
        SELECT
          .from(Approval)
          .orderBy('requestDate desc')
      );
    }

    /*
     * Manager can read approvals assigned/delegated to themselves.
     */
    if (hasRole(req, 'ManagerRole')) {
      const currentEmployee = await getEmployeeForCurrentUser(req);

      if (!currentEmployee) {
        return [];
      }

      return tx.run(
        SELECT
          .from(Approval)
          .where([
            { ref: ['approvedBy_ID'] },
            '=',
            { val: currentEmployee.ID },
            'or',
            { ref: ['delegatedTo_ID'] },
            '=',
            { val: currentEmployee.ID }
          ])
          .orderBy('requestDate desc')
      );
    }

    return [];
  });

  /*
   * ------------------------------------------------------------------
   * requestApproval(employeeId, approvalType, approverId, comments)
   * ------------------------------------------------------------------
   */

  this.on('requestApproval', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    const {
      employeeId,
      approvalType,
      approverId,
      comments
    } = req.data;

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    if (!approverId) {
      return req.reject(400, 'approverId is required.');
    }

    const employee = await getEmployeeById(tx, employeeId);

    if (!employee) {
      return req.reject(404, 'Employee or candidate not found.');
    }

    const approver = await getEmployeeById(tx, approverId);

    if (!approver) {
      return req.reject(404, 'Approver employee not found.');
    }

    /*
     * Avoid duplicate pending approval for same employee and approval type.
     */
    const normalizedType = normalizeApprovalType(approvalType);

    const existingPending = await tx.run(
      SELECT.one
        .from(Approval)
        .where({
          requestedBy_ID: employeeId,
          approvalType: normalizedType,
          status: 'Pending'
        })
    );

    if (existingPending) {
      return req.reject(
        409,
        `Pending ${normalizedType} approval already exists for this employee.`
      );
    }

    const approvalId = cds.utils.uuid();

    const initialComments = comments
      ? appendComment(null, userInfo, comments)
      : null;

    await tx.run(
      INSERT.into(Approval).entries({
        ID: approvalId,
        approvalType: normalizedType,
        status: 'Pending',
        comments: initialComments,
        requestedBy_ID: employeeId,
        approvedBy_ID: approverId,
        requestDate: now()
      })
    );

    LOG.info(`Approval ${approvalId} requested by ${userInfo.userId}`);

    return {
      success: true,
      message: 'Approval request created successfully.',
      ID: approvalId
    };
  });

  /*
   * ------------------------------------------------------------------
   * approveRequest(approvalId, comments)
   * ------------------------------------------------------------------
   */

  this.on('approveRequest', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    const {
      approvalId,
      comments
    } = req.data;

    const approval = await ensureApprovalExists(req, tx, approvalId);

    await ensureCurrentManagerCanAct(req, approval);

    validateApprovalStatusForDecision(req, approval);

    const updatedComments = comments
      ? appendComment(approval.comments, userInfo, comments)
      : approval.comments;

    await tx.run(
      UPDATE(Approval)
        .set({
          status: 'Approved',
          decisionDate: now(),
          comments: updatedComments || null
        })
        .where({ ID: approvalId })
    );

    LOG.info(`Approval ${approvalId} approved by ${userInfo.userId}`);

    /*
     * For DocumentApproval type: update document status and notify
     * both the candidate and the HR who raised the request.
     */
    if (approval.approvalType === 'DocumentApproval' && approval.workflowId) {
      try {
        const docTx = cds.tx({ user: new cds.User.Privileged() });
        const document = await docTx.run(SELECT.one.from(Document).where({ ID: approval.workflowId }));
        if (document) {
          await docTx.run(UPDATE(Document).set({ status: 'Approved' }).where({ ID: document.ID }));

          // Notify the candidate
          const candidate = await docTx.run(SELECT.one.from(Employee).where({ ID: document.employee_ID }));
          if (candidate && candidate.userId) {
            await sendDocApprovalNotification(
              candidate.userId,
              'Document Approved ✅',
              `Your document "${document.fileName}" has been approved by your manager. Your onboarding is progressing well!`,
              approvalId
            );
          }

          // Notify HR (the requestedBy employee)
          if (approval.requestedBy_ID) {
            const hrEmployee = await docTx.run(SELECT.one.from(Employee).where({ ID: approval.requestedBy_ID }));
            if (hrEmployee && hrEmployee.userId) {
              await sendDocApprovalNotification(
                hrEmployee.userId,
                'Document Approval Confirmed',
                `Manager has approved the document "${document.fileName}" for ${candidate ? candidate.firstName + ' ' + candidate.lastName : 'the candidate'}.`,
                approvalId
              );
            }
          }
        }
        await docTx.commit();
      } catch (notifErr) {
        LOG.warn('DocumentApproval post-approve notification error:', notifErr.message);
      }
    }

    return {
      success: true,
      message: 'Approval request approved successfully.',
      ID: approvalId
    };
  });

  /*
   * ------------------------------------------------------------------
   * rejectRequest(approvalId, comments)
   * ------------------------------------------------------------------
   */

  this.on('rejectRequest', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    const {
      approvalId,
      comments
    } = req.data;

    const approval = await ensureApprovalExists(req, tx, approvalId);

    await ensureCurrentManagerCanAct(req, approval);

    validateApprovalStatusForDecision(req, approval);

    const updatedComments = comments
      ? appendComment(approval.comments, userInfo, comments)
      : approval.comments;

    await tx.run(
      UPDATE(Approval)
        .set({
          status: 'Rejected',
          decisionDate: now(),
          comments: updatedComments || null
        })
        .where({ ID: approvalId })
    );

    LOG.info(`Approval ${approvalId} rejected by ${userInfo.userId}`);

    /*
     * For DocumentApproval type: update document status and notify
     * both the candidate and the HR who raised the request.
     */
    if (approval.approvalType === 'DocumentApproval' && approval.workflowId) {
      try {
        const docTx = cds.tx({ user: new cds.User.Privileged() });
        const document = await docTx.run(SELECT.one.from(Document).where({ ID: approval.workflowId }));
        if (document) {
          await docTx.run(UPDATE(Document).set({ status: 'ApprovalRejected' }).where({ ID: document.ID }));

          // Notify the candidate
          const candidate = await docTx.run(SELECT.one.from(Employee).where({ ID: document.employee_ID }));
          if (candidate && candidate.userId) {
            await sendDocApprovalNotification(
              candidate.userId,
              'Document Approval Rejected ❌',
              `Your document "${document.fileName}" was not approved by your manager. ${comments ? 'Reason: ' + comments : 'Please contact HR for more information.'}`,
              approvalId
            );
          }

          // Notify HR
          if (approval.requestedBy_ID) {
            const hrEmployee = await docTx.run(SELECT.one.from(Employee).where({ ID: approval.requestedBy_ID }));
            if (hrEmployee && hrEmployee.userId) {
              await sendDocApprovalNotification(
                hrEmployee.userId,
                'Document Approval Rejected by Manager',
                `Manager rejected the document "${document.fileName}" for ${candidate ? candidate.firstName + ' ' + candidate.lastName : 'the candidate'}. ${comments ? 'Reason: ' + comments : ''}`,
                approvalId
              );
            }
          }
        }
        await docTx.commit();
      } catch (notifErr) {
        LOG.warn('DocumentApproval post-reject notification error:', notifErr.message);
      }
    }

    return {
      success: true,
      message: 'Approval request rejected successfully.',
      ID: approvalId
    };
  });

  /*
   * ------------------------------------------------------------------
   * MyPendingApprovals()
   * ------------------------------------------------------------------
   */

  this.on('MyPendingApprovals', async req => {
    const tx = cds.tx(req);

    const currentEmployee = await getEmployeeForCurrentUser(req);

    if (!currentEmployee) {
      return [];
    }

    return tx.run(
      SELECT
        .from(Approval)
        .where([
          '(',
          { ref: ['approvedBy_ID'] },
          '=',
          { val: currentEmployee.ID },
          'or',
          { ref: ['delegatedTo_ID'] },
          '=',
          { val: currentEmployee.ID },
          ')',
          'and',
          { ref: ['status'] },
          '=',
          { val: 'Pending' }
        ])
        .orderBy('requestDate asc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * ApprovalHistory(employeeId)
   * ------------------------------------------------------------------
   */

  this.on('ApprovalHistory', async req => {
    const tx = cds.tx(req);
    const { employeeId } = req.data;

    if (!employeeId) {
      return req.reject(400, 'employeeId is required.');
    }

    const employee = await getEmployeeById(tx, employeeId);

    if (!employee) {
      return req.reject(404, 'Employee not found.');
    }

    /*
     * HR sees full employee approval history.
     * Manager sees history only if assigned/delegated for that employee.
     */
    if (hasRole(req, 'HRRole')) {
      return tx.run(
        SELECT
          .from(Approval)
          .where({ requestedBy_ID: employeeId })
          .orderBy('requestDate desc')
      );
    }

    const currentEmployee = await getEmployeeForCurrentUser(req);

    if (!currentEmployee) {
      return [];
    }

    return tx.run(
      SELECT
        .from(Approval)
        .where([
          { ref: ['requestedBy_ID'] },
          '=',
          { val: employeeId },
          'and',
          '(',
          { ref: ['approvedBy_ID'] },
          '=',
          { val: currentEmployee.ID },
          'or',
          { ref: ['delegatedTo_ID'] },
          '=',
          { val: currentEmployee.ID },
          ')'
        ])
        .orderBy('requestDate desc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * delegateApproval(approvalId, newApproverId, reason)
   * ------------------------------------------------------------------
   */

  this.on('delegateApproval', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    const {
      approvalId,
      newApproverId,
      reason
    } = req.data;

    const approval = await ensureApprovalExists(req, tx, approvalId);

    await ensureCurrentManagerCanAct(req, approval);

    if (!newApproverId) {
      return req.reject(400, 'newApproverId is required.');
    }

    if (approval.status === 'Approved' || approval.status === 'Rejected') {
      return req.reject(400, 'Finalized approval cannot be delegated.');
    }

    const newApprover = await getEmployeeById(tx, newApproverId);

    if (!newApprover) {
      return req.reject(404, 'New approver employee not found.');
    }

    const delegationComment = reason
      ? `Approval delegated to ${newApprover.email || newApprover.employeeId || newApproverId}. Reason: ${reason}`
      : `Approval delegated to ${newApprover.email || newApprover.employeeId || newApproverId}.`;

    const updatedComments = appendComment(
      approval.comments,
      userInfo,
      delegationComment
    );

    await tx.run(
      UPDATE(Approval)
        .set({
          status: 'Pending',
          delegatedTo_ID: newApproverId,
          delegatedReason: reason || null,
          comments: updatedComments
        })
        .where({ ID: approvalId })
    );

    LOG.info(`Approval ${approvalId} delegated by ${userInfo.userId} to ${newApproverId}`);

    return {
      success: true,
      message: 'Approval delegated successfully.',
      ID: approvalId
    };
  });

  /*
   * ------------------------------------------------------------------
   * addApprovalComment(approvalId, comment)
   * ------------------------------------------------------------------
   */

  this.on('addApprovalComment', async req => {
    const tx = cds.tx(req);
    const userInfo = getCurrentUserInfo(req);

    const {
      approvalId,
      comment
    } = req.data;

    const approval = await ensureApprovalExists(req, tx, approvalId);

    if (!hasRole(req, 'HRRole')) {
      await ensureCurrentManagerCanAct(req, approval);
    }

    if (!comment || !String(comment).trim()) {
      return req.reject(400, 'comment is required.');
    }

    const updatedComments = appendComment(
      approval.comments,
      userInfo,
      comment
    );

    await tx.run(
      UPDATE(Approval)
        .set({
          comments: updatedComments
        })
        .where({ ID: approvalId })
    );

    LOG.info(`Comment added to approval ${approvalId} by ${userInfo.userId}`);

    return {
      success: true,
      message: 'Approval comment added successfully.',
      ID: approvalId
    };
  });
});
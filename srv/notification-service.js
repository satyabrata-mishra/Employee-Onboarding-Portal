const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {
  const LOG = cds.log('notification-service');

  /*
   * IMPORTANT:
   * Use the real DB entity from db/schema.cds.
   * Do NOT use this.entities.Notifications for SELECT/INSERT/UPDATE/DELETE,
   * because that is a service projection and can cause table-not-found errors.
   */
  const {
    Notification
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

  function now() {
    return new Date();
  }

  function normalizeStatus(status) {
    const value = String(status || '').trim();

    const allowedStatuses = [
      'Unread',
      'Read'
    ];

    if (!value) {
      return 'Unread';
    }

    return allowedStatuses.includes(value) ? value : null;
  }

  function normalizePriority(priority) {
    const value = String(priority || '').trim();

    if (!value) {
      return 'Medium';
    }

    const allowedPriorities = [
      'Low',
      'Medium',
      'High'
    ];

    return allowedPriorities.includes(value) ? value : null;
  }

  function normalizeType(type) {
    const value = String(type || '').trim();

    if (!value) {
      return 'General';
    }

    const allowedTypes = [
      'General',
      'Task',
      'Document',
      'Approval',
      'Asset',
      'Onboarding'
    ];

    return allowedTypes.includes(value) ? value : 'General';
  }

  function getCurrentUserRole(req) {
    if (hasRole(req, 'HRRole')) {
      return 'HRRole';
    }

    if (hasRole(req, 'ManagerRole')) {
      return 'ManagerRole';
    }

    if (hasRole(req, 'ITRole')) {
      return 'ITRole';
    }

    if (hasRole(req, 'CandidateRole')) {
      return 'CandidateRole';
    }

    if (hasRole(req, 'AuditorRole')) {
      return 'AuditorRole';
    }

    return '';
  }

  function trimOrNull(value) {
    if (value === undefined || value === null) {
      return null;
    }

    const trimmed = String(value).trim();
    return trimmed || null;
  }

  async function getNotificationById(tx, notificationId) {
    return tx.run(
      SELECT.one
        .from(Notification)
        .where({ ID: notificationId })
    );
  }

  async function ensureNotificationExists(req, tx, notificationId) {
    if (!notificationId) {
      return req.reject(400, 'notificationId is required.');
    }

    const notification = await getNotificationById(tx, notificationId);

    if (!notification) {
      return req.reject(404, 'Notification not found.');
    }

    return notification;
  }

  function canCurrentUserAccessNotification(req, notification) {
    /*
     * HR can access all notifications.
     */
    if (hasRole(req, 'HRRole')) {
      return true;
    }

    const userInfo = getCurrentUserInfo(req);
    const currentRole = getCurrentUserRole(req);

    const matchesRecipientId =
      notification.recipientId === userInfo.userId ||
      notification.recipientId === userInfo.email;

    const matchesRecipientRole =
      notification.recipientRole &&
      notification.recipientRole === currentRole;

    return Boolean(matchesRecipientId || matchesRecipientRole);
  }

  function buildCurrentUserNotificationWhere(req, unreadOnly = false) {
    const userInfo = getCurrentUserInfo(req);
    const currentRole = getCurrentUserRole(req);

    const where = [
      '(',
      { ref: ['recipientId'] },
      '=',
      { val: userInfo.userId },
      'or',
      { ref: ['recipientId'] },
      '=',
      { val: userInfo.email },
      'or',
      { ref: ['recipientRole'] },
      '=',
      { val: currentRole },
      ')'
    ];

    if (unreadOnly) {
      where.push(
        'and',
        { ref: ['status'] },
        '=',
        { val: 'Unread' }
      );
    }

    return where;
  }

  /*
   * ------------------------------------------------------------------
   * Validation for direct entity CREATE
   * ------------------------------------------------------------------
   */

  this.before('CREATE', 'Notifications', req => {
    const data = req.data;

    if (!data.title || !String(data.title).trim()) {
      return req.reject(400, 'title is required.');
    }

    if (!data.message || !String(data.message).trim()) {
      return req.reject(400, 'message is required.');
    }

    if (!data.recipientId && !data.recipientRole) {
      return req.reject(400, 'Either recipientId or recipientRole is required.');
    }

    const normalizedStatus = normalizeStatus(data.status);

    if (!normalizedStatus) {
      return req.reject(400, 'Invalid status. Allowed values: Unread, Read.');
    }

    const normalizedPriority = normalizePriority(data.priority);

    if (!normalizedPriority) {
      return req.reject(400, 'Invalid priority. Allowed values: Low, Medium, High.');
    }

    data.title = String(data.title).trim();
    data.message = String(data.message).trim();
    data.recipientId = trimOrNull(data.recipientId);
    data.recipientRole = trimOrNull(data.recipientRole);
    data.status = normalizedStatus;
    data.priority = normalizedPriority;
    data.type = normalizeType(data.type);
    data.relatedEntity = trimOrNull(data.relatedEntity);
    data.relatedEntityId = trimOrNull(data.relatedEntityId);

    if (data.status === 'Read' && !data.readAt) {
      data.readAt = now();
    }
  });

  /*
   * ------------------------------------------------------------------
   * Validation for direct entity UPDATE
   * ------------------------------------------------------------------
   */

  this.before('UPDATE', 'Notifications', req => {
    const data = req.data;

    if (data.title !== undefined && data.title !== null) {
      data.title = String(data.title).trim();

      if (!data.title) {
        return req.reject(400, 'title cannot be empty.');
      }
    }

    if (data.message !== undefined && data.message !== null) {
      data.message = String(data.message).trim();

      if (!data.message) {
        return req.reject(400, 'message cannot be empty.');
      }
    }

    if (data.status !== undefined && data.status !== null) {
      const normalizedStatus = normalizeStatus(data.status);

      if (!normalizedStatus) {
        return req.reject(400, 'Invalid status. Allowed values: Unread, Read.');
      }

      data.status = normalizedStatus;

      if (normalizedStatus === 'Read' && !data.readAt) {
        data.readAt = now();
      }
    }

    if (data.priority !== undefined && data.priority !== null) {
      const normalizedPriority = normalizePriority(data.priority);

      if (!normalizedPriority) {
        return req.reject(400, 'Invalid priority. Allowed values: Low, Medium, High.');
      }

      data.priority = normalizedPriority;
    }

    if (data.type !== undefined && data.type !== null) {
      data.type = normalizeType(data.type);
    }

    if (data.recipientId !== undefined) {
      data.recipientId = trimOrNull(data.recipientId);
    }

    if (data.recipientRole !== undefined) {
      data.recipientRole = trimOrNull(data.recipientRole);
    }

    if (data.relatedEntity !== undefined) {
      data.relatedEntity = trimOrNull(data.relatedEntity);
    }

    if (data.relatedEntityId !== undefined) {
      data.relatedEntityId = trimOrNull(data.relatedEntityId);
    }
  });

  /*
   * ------------------------------------------------------------------
   * Explicit READ handler
   * ------------------------------------------------------------------
   *
   * This avoids CAP/HANA attempting to query a physical table named:
   * NOTIFICATIONSERVICE_NOTIFICATIONS
   *
   * Instead, we always read from:
   * onboarding.Notification
   */

  this.on('READ', 'Notifications', async req => {
    const tx = cds.tx(req);

    /*
     * Single notification read:
     * GET /odata/v4/notification-service/Notifications(ID)
     */
    if (req.data && req.data.ID) {
      const notification = await tx.run(
        SELECT.one
          .from(Notification)
          .where({ ID: req.data.ID })
      );

      if (!notification) {
        return null;
      }

      if (!canCurrentUserAccessNotification(req, notification)) {
        return req.reject(403, 'You are not authorized to access this notification.');
      }

      return notification;
    }

    /*
     * HR can read all notifications.
     */
    if (hasRole(req, 'HRRole')) {
      return tx.run(
        SELECT
          .from(Notification)
          .orderBy('createdAt desc')
      );
    }

    /*
     * Other users can read notifications sent to:
     * - their userId
     * - their email
     * - their role
     */
    return tx.run(
      SELECT
        .from(Notification)
        .where(buildCurrentUserNotificationWhere(req))
        .orderBy('createdAt desc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * MyNotifications()
   * ------------------------------------------------------------------
   *
   * GET /odata/v4/notification-service/MyNotifications()
   */

  this.on('MyNotifications', async req => {
    const tx = cds.tx(req);

    return tx.run(
      SELECT
        .from(Notification)
        .where(buildCurrentUserNotificationWhere(req))
        .orderBy('createdAt desc')
    );
  });

  /*
   * ------------------------------------------------------------------
   * sendNotification(...)
   * ------------------------------------------------------------------
   *
   * POST /odata/v4/notification-service/sendNotification
   */

  this.on('sendNotification', async req => {
    const tx = cds.tx(req);

    const {
      recipientId,
      recipientRole,
      title,
      message,
      type,
      priority,
      relatedEntity,
      relatedEntityId
    } = req.data;

    if (!title || !String(title).trim()) {
      return req.reject(400, 'title is required.');
    }

    if (!message || !String(message).trim()) {
      return req.reject(400, 'message is required.');
    }

    if (!recipientId && !recipientRole) {
      return req.reject(400, 'Either recipientId or recipientRole is required.');
    }

    const normalizedPriority = normalizePriority(priority);

    if (!normalizedPriority) {
      return req.reject(400, 'Invalid priority. Allowed values: Low, Medium, High.');
    }

    const notificationId = cds.utils.uuid();

    await tx.run(
      INSERT.into(Notification).entries({
        ID: notificationId,
        title: String(title).trim(),
        message: String(message).trim(),
        recipientId: trimOrNull(recipientId),
        recipientRole: trimOrNull(recipientRole),
        status: 'Unread',
        priority: normalizedPriority,
        type: normalizeType(type),
        relatedEntity: trimOrNull(relatedEntity),
        relatedEntityId: trimOrNull(relatedEntityId)
      })
    );

    LOG.info(`Notification ${notificationId} created.`);

    return {
      success: true,
      message: 'Notification sent successfully.',
      ID: notificationId
    };
  });

  /*
   * ------------------------------------------------------------------
   * markNotificationRead(notificationId)
   * ------------------------------------------------------------------
   *
   * POST /odata/v4/notification-service/markNotificationRead
   */

  this.on('markNotificationRead', async req => {
    const tx = cds.tx(req);

    const {
      notificationId
    } = req.data;

    const notification = await ensureNotificationExists(req, tx, notificationId);

    if (!canCurrentUserAccessNotification(req, notification)) {
      return req.reject(403, 'You are not authorized to update this notification.');
    }

    if (notification.status === 'Read') {
      return {
        success: true,
        message: 'Notification is already marked as read.',
        ID: notificationId
      };
    }

    await tx.run(
      UPDATE(Notification)
        .set({
          status: 'Read',
          readAt: now()
        })
        .where({ ID: notificationId })
    );

    return {
      success: true,
      message: 'Notification marked as read.',
      ID: notificationId
    };
  });

  /*
   * ------------------------------------------------------------------
   * markAllNotificationsRead()
   * ------------------------------------------------------------------
   *
   * POST /odata/v4/notification-service/markAllNotificationsRead
   */

  this.on('markAllNotificationsRead', async req => {
    const tx = cds.tx(req);

    const whereClause = buildCurrentUserNotificationWhere(req, true);

    await tx.run(
      UPDATE(Notification)
        .set({
          status: 'Read',
          readAt: now()
        })
        .where(whereClause)
    );

    return {
      success: true,
      message: 'All notifications marked as read.',
      ID: ''
    };
  });

  LOG.info('NotificationService initialized successfully.');
});
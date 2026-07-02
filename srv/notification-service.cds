using onboarding from '../db/schema';
using { onboarding.common as common } from './common/types';

service NotificationService @(path: '/notification-service') {

  /*
   * Notifications projection.
   *
   * HR:
   * - Can read all notifications.
   *
   * Candidate, Manager, IT:
   * - Can read own notifications.
   *
   * Ownership filtering is handled in notification-service.js.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole']
    },
    {
      grant : ['CREATE'],
      to    : ['HRRole', 'ManagerRole', 'ITRole']
    },
    {
      grant : ['UPDATE', 'DELETE'],
      to    : ['HRRole']
    }
  ]
  entity Notifications as projection on onboarding.Notification;


  /*
   * Returns notifications for the current logged-in user.
   *
   * GET /odata/v4/notification-service/MyNotifications()
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  function MyNotifications()
    returns many Notifications;


  /*
   * Sends a notification to a user or role.
   *
   * POST /odata/v4/notification-service/sendNotification
   */
  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  action sendNotification(
    recipientId     : String(150),
    recipientRole   : String(50),
    title           : String(150),
    message         : String(1000),
    type            : String(50),
    priority        : String(30),
    relatedEntity   : String(100),
    relatedEntityId : String(100)
  ) returns common.ActionResult;


  /*
   * Marks one notification as read.
   *
   * POST /odata/v4/notification-service/markNotificationRead
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  action markNotificationRead(
    notificationId : UUID
  ) returns common.ActionResult;


  /*
   * Marks all current user's notifications as read.
   *
   * POST /odata/v4/notification-service/markAllNotificationsRead
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  action markAllNotificationsRead()
    returns common.ActionResult;

}
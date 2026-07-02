using onboarding from '../db/schema';
using { onboarding.common as common } from './common/types';

service TaskService @(path: '/task-service') {

  /*
   * Task entity projection.
   *
   * HR can manage all tasks.
   * Candidate, Manager, and IT can read tasks assigned to them.
   * Additional scoping is handled in task-service.js.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole']
    },
    {
      grant : ['CREATE', 'UPDATE', 'DELETE'],
      to    : ['HRRole']
    }
  ]
  entity Tasks as projection on onboarding.Task;


  /*
   * Returns tasks assigned to the current logged-in user.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  function MyTasks()
    returns many Tasks;


  /*
   * Completes a task.
   *
   * Used by:
   * - Candidate for profile/document tasks
   * - Manager for approval tasks
   * - IT for asset allocation tasks
   * - HR for administrative tasks
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  action completeTask(
    taskId   : UUID,
    comments : String(500)
  ) returns common.ActionResult;


  /*
   * Reassigns a task to another employee.
   *
   * Used when:
   * - Manager is unavailable
   * - HR needs to assign task to different owner
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole', 'ManagerRole']
    }
  ]
  action reassignTask(
    taskId        : UUID,
    newAssigneeId : UUID,
    reason        : String(500)
  ) returns common.ActionResult;


  /*
   * Adds or appends a comment to a task.
   *
   * This uses the current Task.comments field.
   * Later we can move this to CommentService for full comment history.
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  action addTaskComment(
    taskId  : UUID,
    comment : String(500)
  ) returns common.ActionResult;

}
using onboarding from '../db/schema';
using { onboarding.common as common } from './common/types';

service ApprovalService @(path: '/approval-service') {

  /*
   * Approval projection.
   *
   * HR:
   * - Can read all approvals
   * - Can create approval requests
   *
   * Manager:
   * - Can read assigned/delegated approvals
   * - Can approve/reject/delegate approvals
   *
   * Additional filtering is handled in approval-service.js.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole']
    },
    {
      grant : ['CREATE', 'UPDATE'],
      to    : ['HRRole', 'ManagerRole']
    }
  ]
  entity Approvals as projection on onboarding.Approval;


  /*
   * HR requests approval from manager.
   *
   * POST /odata/v4/approval-service/requestApproval
   */
  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['HRRole']
    }
  ]
  action requestApproval(
    employeeId   : UUID,
    approvalType : String(50),
    approverId   : UUID,
    comments     : String(500)
  ) returns common.ActionResult;


  /*
   * Manager approves request.
   *
   * POST /odata/v4/approval-service/approveRequest
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['ManagerRole']
    }
  ]
  action approveRequest(
    approvalId : UUID,
    comments   : String(500)
  ) returns common.ActionResult;


  /*
   * Manager rejects request.
   *
   * POST /odata/v4/approval-service/rejectRequest
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['ManagerRole']
    }
  ]
  action rejectRequest(
    approvalId : UUID,
    comments   : String(500)
  ) returns common.ActionResult;


  /*
   * Manager gets pending approvals assigned/delegated to current user.
   *
   * GET /odata/v4/approval-service/MyPendingApprovals()
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['ManagerRole']
    }
  ]
  function MyPendingApprovals()
    returns many Approvals;


  /*
   * HR/Manager gets approval history for an employee.
   *
   * GET /odata/v4/approval-service/ApprovalHistory(employeeId=<uuid>)
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole']
    }
  ]
  function ApprovalHistory(
    employeeId : UUID
  ) returns many Approvals;


  /*
   * Delegate approval to another approver.
   *
   * POST /odata/v4/approval-service/delegateApproval
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['ManagerRole', 'HRRole']
    }
  ]
  action delegateApproval(
    approvalId    : UUID,
    newApproverId : UUID,
    reason        : String(500)
  ) returns common.ActionResult;


  /*
   * Adds comment to approval.
   *
   * For now this appends to Approval.comments.
   * Later we can move this to CommentService for full comment history.
   *
   * POST /odata/v4/approval-service/addApprovalComment
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole', 'ManagerRole']
    }
  ]
  action addApprovalComment(
    approvalId : UUID,
    comment    : String(500)
  ) returns common.ActionResult;

}
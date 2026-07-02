using onboarding from '../db/schema';

service AuditLogService @(path: '/audit-log-service') {

  /*
   * Audit logs are read-only from API perspective.
   *
   * HR:
   * - Can read all audit logs.
   *
   * Auditor:
   * - Can read all audit logs.
   *
   * Other roles should not directly access audit logs.
   */
  @readonly
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'AuditorRole']
    }
  ]
  entity AuditLogs as projection on onboarding.AuditLog;


  /*
   * Returns audit logs for a specific entity instance.
   *
   * Example:
   * entityName = 'Document'
   * entityId   = '<document uuid>'
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'AuditorRole']
    }
  ]
  function AuditLogsByEntity(
    entityName : String(100),
    entityId   : String(100)
  ) returns many AuditLogs;


  /*
   * Returns audit history for an employee.
   *
   * This can include:
   * - Employee updates
   * - Onboarding records
   * - Documents
   * - Approvals
   * - Asset allocations
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'AuditorRole']
    }
  ]
  function EmployeeAuditHistory(
    employeeId : UUID
  ) returns many AuditLogs;

}
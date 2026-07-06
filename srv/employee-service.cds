using onboarding from '../db/schema';
using { onboarding.common as common } from './common/types';

service EmployeeService @(path: '/employee-service') {

  /*
   * Employees entity
   *
   * HR:
   *  - Full employee CRUD
   *
   * Manager:
   *  - Read team members
   *  - Additional scoping is handled in employee-service.js
   *
   * IT:
   *  - Read employee information required for asset allocation
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole', 'ITRole']
    },
    {
      grant : ['CREATE', 'UPDATE', 'DELETE'],
      to    : ['HRRole']
    }
  ]
  entity Employees as projection on onboarding.Employee;


  /*
   * Departments entity
   *
   * HR maintains departments.
   * Manager and IT can read departments for value-help/display purposes.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole', 'ITRole']
    },
    {
      grant : ['CREATE', 'UPDATE', 'DELETE'],
      to    : ['HRRole']
    }
  ]
  entity Departments as projection on onboarding.Department;

  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  entity Designations as projection on onboarding.Designation;

  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  entity Locations as projection on onboarding.Location;


  /*
   * Current logged-in user information.
   *
   * Used by frontend for:
   *  - Welcome header
   *  - Role-based routing
   *  - User-specific screen rendering
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole', 'AuditorRole']
    }
  ]
  function CurrentUser()
    returns common.CurrentUserResult;


  /*
   * Current logged-in user's application roles.
   *
   * Used by frontend to determine which dashboard/cards/actions to show.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole', 'AuditorRole']
    }
  ]
  function UserRoles()
    returns many common.UserRoleResult;


  /*
   * Candidate self-service profile.
   *
   * The implementation finds employee profile by:
   *  - userId
   *  - fallback email
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  function MyProfile()
    returns Employees;


  /*
   * Candidate profile update.
   *
   * We use an action instead of PATCH /MyProfile because MyProfile is a function,
   * not a real entity set.
   *
   * Only safe candidate-editable fields are exposed here.
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['CandidateRole']
    }
  ]
  action updateMyProfile(
    firstName : String(100),
    lastName  : String(100),
    phone     : String(20)
  ) returns Employees;


  /*
   * Candidate onboarding status.
   *
   * Used by Candidate Dashboard.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole']
    }
  ]
  function MyOnboardingStatus()
    returns common.OnboardingStatusResult;


  /*
   * Manager team members.
   *
   * Used by Manager Dashboard.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['ManagerRole']
    }
  ]
  function ManagerTeam()
    returns many Employees;


  /*
   * HR action to convert candidate to active employee.
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action activateCandidate(
    employeeId : UUID
  ) returns common.ActionResult;


  /*
   * HR action to deactivate employee.
   *
   * Useful for future offboarding support.
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action deactivateEmployee(
    employeeId : UUID,
    reason     : String(500)
  ) returns common.ActionResult;

  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action assignReportingManager(
    employeeId : UUID,
    managerId  : UUID
  ) returns common.ActionResult;

  action login(
    employeeId : String,
    password   : String
  ) returns {
    success    : Boolean;
    message    : String;
    employee   : {
      ID            : UUID;
      employeeId    : String;
      firstName     : String;
      lastName      : String;
      email         : String;
      role          : String;
      userId        : String;
      isFirstLogin  : Boolean;
    }
  };

  action changePassword(
    employeeId  : String,
    newPassword : String
  ) returns {
    success     : Boolean;
    message     : String;
  };

}
using onboarding from '../db/schema';
using { onboarding.common as common } from './common/types';

service OnboardingService @(path: '/onboarding-service') {

  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole', 'ITRole', 'CandidateRole']
    },
    {
      grant : ['CREATE', 'UPDATE', 'DELETE'],
      to    : ['HRRole']
    }
  ]
  entity OnboardingProcesses as projection on onboarding.OnboardingProcess;

  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole', 'ITRole', 'CandidateRole']
    }
  ]
  entity Employees as projection on onboarding.Employee;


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


  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['HRRole']
    }
  ]
  action startOnboarding(
    employeeId : UUID
  ) returns common.ActionResult;


  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action completeHRStep(
    onboardingId : UUID
  ) returns common.ActionResult;


  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['ManagerRole']
    }
  ]
  action approveManagerStep(
    onboardingId : UUID,
    comments     : String(500)
  ) returns common.ActionResult;


  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['ITRole']
    }
  ]
  action completeITStep(
    onboardingId : UUID
  ) returns common.ActionResult;


  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action completeOnboarding(
    onboardingId : UUID
  ) returns common.ActionResult;


  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  function MyTasks()
    returns many Tasks;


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


  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  function OnboardingTimeline(
    employeeId : UUID
  ) returns many common.TimelineResult;


  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole']
    }
  ]
  function OnboardingChecklist(
    employeeId : UUID
  ) returns many common.ChecklistResult;


  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action reopenOnboardingStep(
    onboardingId : UUID,
    stepName     : String(100),
    reason       : String(500)
  ) returns common.ActionResult;


  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action cancelOnboarding(
    onboardingId : UUID,
    reason       : String(500)
  ) returns common.ActionResult;


  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['HRRole']
    }
  ]
  action assignOnboardingTask(
    onboardingId : UUID,
    employeeId   : UUID,
    title        : String(150),
    description  : String(500),
    dueDate      : Date,
    taskType     : String(50)
  ) returns common.ActionResult;

}
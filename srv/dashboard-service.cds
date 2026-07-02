using { onboarding.common as common } from './common/types';

service DashboardService @(path: '/dashboard-service') {

  /*
   * Candidate dashboard.
   *
   * Shows:
   * - Own onboarding status
   * - Pending tasks
   * - Uploaded/verified documents
   * - Allocated assets
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole']
    }
  ]
  function CandidateDashboard()
    returns common.CandidateDashboardResult;


  /*
   * HR dashboard.
   *
   * Shows:
   * - Total candidates
   * - Onboarding progress
   * - Pending document verification
   * - Pending manager approvals
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole']
    }
  ]
  function HRDashboard()
    returns common.HRDashboardResult;


  /*
   * Manager dashboard.
   *
   * Shows:
   * - Team size
   * - Pending approvals
   * - Team onboarding count
   * - Approvals done this month
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['ManagerRole']
    }
  ]
  function ManagerDashboard()
    returns common.ManagerDashboardResult;


  /*
   * IT dashboard.
   *
   * Shows:
   * - Asset inventory stats
   * - Pending asset allocation indicators
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['ITRole']
    }
  ]
  function ITDashboard()
    returns common.ITDashboardResult;


  /*
   * Generic dashboard summary.
   *
   * Used by admin/overview screens.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  function DashboardSummary()
    returns common.DashboardSummaryResult;


  /*
   * Onboarding statistics.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole']
    }
  ]
  function OnboardingStats()
    returns common.OnboardingStatsResult;


  /*
   * Asset statistics.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['ITRole', 'HRRole']
    }
  ]
  function AssetStats()
    returns common.AssetStatsResult;


  /*
   * Approval statistics.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole']
    }
  ]
  function ApprovalStats()
    returns common.ApprovalStatsResult;

}
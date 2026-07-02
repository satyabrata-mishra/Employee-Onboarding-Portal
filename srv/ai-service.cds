using onboarding from '../db/schema';
using { onboarding.common as common } from './common/types';

service AIService @(path: '/ai-service') {

  /*
   * AI insights generated for employees/candidates.
   *
   * HR:
   * - Can read/create/update insights.
   *
   * Manager:
   * - Can read insights for decision support.
   *
   * Additional filtering can be handled in ai-service.js later.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole']
    },
    {
      grant : ['CREATE', 'UPDATE', 'DELETE'],
      to    : ['HRRole']
    }
  ]
  entity AIInsights as projection on onboarding.AIInsights;


  /*
   * Extracts resume data from a document and stores AI insight.
   *
   * POST /odata/v4/ai-service/extractResumeData
   */
  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['HRRole']
    }
  ]
  action extractResumeData(
    employeeId : UUID,
    documentId : UUID
  ) returns common.AIResumeParseResult;


  /*
   * Returns AI insight for an employee.
   *
   * GET /odata/v4/ai-service/AIInsightsForEmployee(employeeId=<uuid>)
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole', 'ManagerRole']
    }
  ]
  function AIInsightsForEmployee(
    employeeId : UUID
  ) returns AIInsights;


  /*
   * Generates onboarding summary for HR/Manager.
   *
   * POST /odata/v4/ai-service/generateOnboardingSummary
   */
  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['HRRole', 'ManagerRole']
    }
  ]
  action generateOnboardingSummary(
    employeeId : UUID
  ) returns common.AISummaryResult;


  /*
   * Suggests asset package based on designation/role.
   *
   * POST /odata/v4/ai-service/suggestAssetPackage
   */
  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['ITRole', 'HRRole']
    }
  ]
  action suggestAssetPackage(
    employeeId : UUID
  ) returns common.AssetSuggestionResult;


  /*
   * Detects missing mandatory documents.
   *
   * POST /odata/v4/ai-service/detectMissingDocuments
   */
  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['HRRole', 'CandidateRole']
    }
  ]
  action detectMissingDocuments(
    employeeId : UUID
  ) returns common.MissingDocumentsResult;


  /*
   * Validates extracted resume skills against a target role.
   *
   * POST /odata/v4/ai-service/validateResumeAgainstRole
   */
  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['HRRole']
    }
  ]
  action validateResumeAgainstRole(
    employeeId : UUID,
    roleName   : String(100)
  ) returns common.ResumeValidationResult;


  /*
   * Simple placeholder natural-language assistant.
   *
   * POST /odata/v4/ai-service/askAI
   */
  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['CandidateRole', 'HRRole', 'ManagerRole', 'ITRole']
    }
  ]
  action askAI(
    question : String(1000)
  ) returns common.AIQuestionResult;

}
using onboarding from '../db/schema';
using { onboarding.common as common } from './common/types';

service DocumentService @(path: '/document-service') {

  /*
   * Documents
   *
   * Candidate:
   * - Create/upload own documents
   * - Read own documents
   *
   * HR:
   * - Read all documents
   * - Verify/reject documents
   * - Delete documents if required
   *
   * Ownership filtering is handled in document-service.js.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole']
    },
    {
      grant : ['CREATE'],
      to    : ['CandidateRole', 'HRRole']
    },
    {
      grant : ['UPDATE', 'DELETE'],
      to    : ['HRRole']
    }
  ]
  entity Documents as projection on onboarding.Document;

  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole']
    }
  ]
  entity Employees as projection on onboarding.Employee;


  /*
   * Candidate's own documents.
   *
   * GET /odata/v4/document-service/MyDocuments()
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole']
    }
  ]
  function MyDocuments()
    returns many Documents;


  /*
   * HR reads documents for a specific employee/candidate.
   *
   * GET /odata/v4/document-service/EmployeeDocuments(employeeId=<uuid>)
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole']
    }
  ]
  function EmployeeDocuments(
    employeeId : UUID
  ) returns many Documents;


  /*
   * Downloads document data.
   *
   * GET /odata/v4/document-service/downloadDocument(documentId=<uuid>)
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole']
    }
  ]
  function downloadDocument(
    documentId : UUID
  ) returns common.DocumentDownloadResult;


  /*
   * Returns document preview metadata.
   *
   * GET /odata/v4/document-service/previewDocument(documentId=<uuid>)
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole']
    }
  ]
  function previewDocument(
    documentId : UUID
  ) returns common.DocumentPreviewResult;


  /*
   * HR verifies or rejects a document.
   *
   * POST /odata/v4/document-service/verifyDocument
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action verifyDocument(
    documentId : UUID,
    status     : String(30),
    comments   : String(500)
  ) returns common.ActionResult;


  /*
   * HR requests reupload of an invalid/rejected document.
   *
   * POST /odata/v4/document-service/requestDocumentReupload
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action requestDocumentReupload(
    documentId : UUID,
    reason     : String(500)
  ) returns common.ActionResult;


  /*
   * Resume parsing placeholder.
   *
   * POST /odata/v4/document-service/parseResume
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action parseResume(
    documentId : UUID
  ) returns common.AIResumeParseResult;


  /*
   * Document classification placeholder.
   *
   * POST /odata/v4/document-service/classifyDocument
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action classifyDocument(
    documentId : UUID
  ) returns common.DocumentClassificationResult;

}
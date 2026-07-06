using onboarding from '../db/schema';
using { onboarding.common as common } from './common/types';

service DocumentService @(path: '/document-service') {

  /*
   * Documents
   *
   * HR:
   * - Read all documents
   * - Verify/reject documents
   * - Delete documents if required
   * - Request documents from candidates
   * - Forward verified documents for approval
   *
   * Candidate:
   * - Read own documents
   * - Upload documents only when fulfilling an HR request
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
   * DocumentRequests — HR creates requests; candidates see their own.
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole']
    },
    {
      grant : ['CREATE'],
      to    : ['HRRole']
    },
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  entity DocumentRequests as projection on onboarding.DocumentRequest;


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
   * Candidate's own pending document requests from HR.
   *
   * GET /odata/v4/document-service/MyDocumentRequests()
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole']
    }
  ]
  function MyDocumentRequests()
    returns many common.DocumentRequestResult;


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
   * HR reads all document requests for a specific candidate.
   *
   * GET /odata/v4/document-service/EmployeeDocumentRequests(employeeId=<uuid>)
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['HRRole']
    }
  ]
  function EmployeeDocumentRequests(
    employeeId : UUID
  ) returns many common.DocumentRequestResult;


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
   * HR requests a specific document from a candidate.
   *
   * POST /odata/v4/document-service/requestDocument
   */
  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['HRRole']
    }
  ]
  action requestDocument(
    employeeId       : UUID,
    documentTypeCode : String(50),
    documentName     : String(150),
    description      : String(500),
    isMandatory      : Boolean,
    dueDate          : Date,
    remarks          : String(500)
  ) returns common.ActionResult;


  /*
   * Candidate uploads a document to fulfil a specific HR request.
   *
   * POST /odata/v4/document-service/fulfillDocumentRequest
   */
  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['CandidateRole']
    }
  ]
  action fulfillDocumentRequest(
    requestId        : UUID,
    fileName         : String(255),
    fileType         : String(50),
    mimeType         : String(100),
    content          : LargeBinary,
    documentTypeCode : String(50)
  ) returns common.ActionResult;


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
   * HR forwards a verified document to the candidate's assigned manager for approval.
   *
   * POST /odata/v4/document-service/forwardDocumentForApproval
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action forwardDocumentForApproval(
    documentId : UUID,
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
   * HR cancels a pending document request.
   *
   * POST /odata/v4/document-service/cancelDocumentRequest
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['HRRole']
    }
  ]
  action cancelDocumentRequest(
    requestId : UUID,
    reason    : String(500)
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
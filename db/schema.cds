namespace onboarding;

using {
  cuid,
  managed
} from '@sap/cds/common';

aspect AuditFields : managed {

}

entity Employee : cuid, AuditFields {
  employeeId    : String(20);
  firstName     : String(100);
  lastName      : String(100);
  email         : String(150);
  phone         : String(20);

  dateOfJoining : Date;
  status        : String(30);

  role          : String(30);

  department    : Association to Department;
  manager       : Association to Employee;
  assignedHR    : Association to Employee; // HR manager assigned to this candidate

  designation   : Association to Designation;
  location      : Association to Location;

  address       : Composition of one Address
                    on address.employee = $self;

  documents     : Composition of many Document
                    on documents.employee = $self;

  assets        : Association to many AssetAllocation
                    on assets.employee = $self;

  resumeParsed  : Boolean default false;

  userId        : String(100);
  password      : String(255);
  isFirstLogin  : Boolean default true;
}

entity Department : cuid {
  name        : String(100);
  description : String(255);

  manager     : Association to Employee;
}

entity Address : cuid {
  employee : Association to Employee;

  street   : String(200);
  city     : String(100);
  state    : String(100);
  zipCode  : String(20);
  country  : Association to Country;
}

entity Document : cuid, AuditFields {
  fileName             : String(255);
  fileType             : String(50);
  mimeType             : String(100);

  content              : LargeBinary;
  storagePath          : String(1000);
  version              : Integer default 1;
  isLatest             : Boolean default true;
  fileSize             : Integer;

  documentType         : Association to DocumentType;
  classification       : String(50);

  uploadDate           : Timestamp;

  employee             : Association to Employee;
  documentRequest      : Association to DocumentRequest;

  status               : String(30); // Uploaded, UnderReview, Verified, Rejected, ReuploadRequired, ForwardedForApproval, Approved, ApprovalRejected
  verifiedBy           : String(150);
  verifiedAt           : Timestamp;
  verificationComments : String(500);

  aiProcessed          : Boolean default false;
  extractedData        : LargeString;
}

entity Asset : cuid, AuditFields {
  assetId      : String(50);
  assetType    : Association to AssetType;

  model        : String(100);
  serialNumber : String(100);

  status       : String(30); // Available, Reserved, Allocated, Repair, Lost

  purchaseDate : Date;

  remarks      : String(500);
}

entity AssetAllocation : cuid, AuditFields {
  allocationDate     : Date;
  returnDate         : Date;

  status             : String(30); // Reserved, Allocated, Returned

  employee           : Association to Employee;
  asset              : Association to Asset;

  allocatedBy        : String(100);

  receiptConfirmed   : Boolean default false;
  receiptConfirmedAt : Timestamp;

  comments           : String(500);
}

entity Approval : cuid, AuditFields {
  approvalType    : String(50); // Onboarding, Asset, Document

  status          : String(30); // Pending, Approved, Rejected, Delegated
  comments        : String(500);

  requestedBy     : Association to Employee;
  approvedBy      : Association to Employee;

  delegatedTo     : Association to Employee;
  delegatedReason : String(500);

  requestDate     : Timestamp;
  decisionDate    : Timestamp;

  workflowId      : String(100);
}

entity OnboardingProcess : cuid, AuditFields {
  employee        : Association to Employee;

  status          : String(30); // Initiated, InProgress, Completed
  progress        : Integer; // % completion

  hrCompleted     : Boolean default false;
  managerApproved : Boolean default false;
  itCompleted     : Boolean default false;

  startDate       : Timestamp;
  endDate         : Timestamp;
}

entity Task : cuid, AuditFields {
  title       : String(150);
  description : String(500);

  status      : String(30); // Pending, Completed, Cancelled

  dueDate     : Date;
  completedAt : Timestamp;
  completedBy : String(150);
  comments    : String(500);

  assignedTo  : Association to Employee;

  taskType    : String(50);

  onboarding  : Association to OnboardingProcess;
}

entity AIInsights : cuid, AuditFields {
  employee        : Association to Employee;

  resumeSummary   : LargeString;
  extractedSkills : LargeString; // JSON
  experienceYears : Decimal(4, 2);

  confidenceScore : Decimal(5, 2);
}

entity DocumentType {
  key code        : String(50);
      name        : String(100);
      description : String(255);
      active      : Boolean default true;
      sortOrder   : Integer;
}

entity AssetType {
  key code        : String(50);
      name        : String(100);
      description : String(255);
      active      : Boolean default true;
      sortOrder   : Integer;
}

entity Designation {
  key code        : String(50);
      name        : String(100);
      level       : String(50);
      description : String(255);
      active      : Boolean default true;
      sortOrder   : Integer;
}

entity Location {
  key code      : String(50);
      name      : String(100);
      city      : String(100);
      state     : String(100);
      country   : String(100);
      active    : Boolean default true;
      sortOrder : Integer;
}

entity Country {
  key code      : String(10);
      name      : String(100);
      active    : Boolean default true;
      sortOrder : Integer;
}

entity Notification : cuid, AuditFields {
  title           : String(150);
  message         : String(1000);

  recipientId     : String(150); // userId or email
  recipientRole   : String(50);

  status          : String(30);  // Unread, Read
  priority        : String(30);  // Low, Medium, High
  type            : String(50);  // Task, Document, Approval, Asset, Onboarding

  readAt          : Timestamp;

  relatedEntity   : String(100);
  relatedEntityId : String(100);
}

entity DocumentRequest : cuid, AuditFields {
  employee      : Association to Employee;   // the candidate being requested from
  requestedBy   : String(150);               // HR userId who created the request
  documentType  : Association to DocumentType;
  documentName  : String(150);               // For custom or default document name
  description   : String(500);
  isMandatory   : Boolean default true;
  requestReason : String(500);               // Initial reason or instructions
  dueDate       : Date;
  remarks       : String(500);               // Rejection remarks or updates from HR
  status        : String(30);                // Pending, Fulfilled, Rejected, CorrectionsRequested, Cancelled
  documentId    : UUID;                      // UUID of the uploaded document once fulfilled
}

entity AuditLog : cuid {
  entityName : String(100);
  entityId   : String(100);

  action     : String(50);     // CREATE, UPDATE, DELETE, APPROVE, REJECT, ALLOCATE
  oldValue   : LargeString;    // JSON
  newValue   : LargeString;    // JSON

  changedBy  : String(150);
  changedAt  : Timestamp;

  remarks    : String(500);
}

entity AssetRequest : cuid, AuditFields {
  employee      : Association to Employee;
  requestedBy   : Association to Employee;
  requestDate   : Timestamp;
  status        : String(30); // Draft, Submitted, Pending IT Review, Approved, Partially Allocated, Fully Allocated, Rejected, Handed Over, Employee Confirmation Pending, Active, Cancelled
  justification : String(500);
  requiredDate  : Date;
  itRemarks     : String(500);
  items         : Composition of many AssetRequestItem on items.request = $self;
}

entity AssetRequestItem : cuid {
  request       : Association to AssetRequest;
  assetType     : Association to AssetType;
  quantity      : Integer default 1;
  status        : String(30); // Pending, Approved, Rejected, Allocated, Confirmed
  allocatedAsset: Association to Asset;
  remarks       : String(255);
}

entity AssetHistory : cuid {
  asset        : Association to Asset;
  timestamp    : Timestamp;
  performedBy  : String(150);
  prevStatus   : String(30);
  newStatus    : String(30);
  comments     : String(500);
}

extend entity AssetAllocation with {
  requestItem     : Association to AssetRequestItem;
  reportedIssue   : String(50); // WrongAsset, DamagedAsset, MissingAccessories, IncorrectSerial, DefectiveHardware, Other
  issueDetails    : String(500);
  issueReportedAt : Timestamp;
}
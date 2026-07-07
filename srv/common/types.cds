namespace onboarding.common;

type ActionResult {
  success : Boolean;
  message : String;
  ID      : String;
}

type CurrentUserResult {
  userId : String;
  name   : String;
  email  : String;
}

type UserRoleResult {
  role : String;
}

type OnboardingStatusResult {
  employeeId      : String;
  status          : String;
  progress        : Integer;
  currentStep     : String;
  pendingWith     : String;
  expectedEndDate : Date;
}

type TimelineResult {
  stepName    : String;
  status      : String;
  completedBy : String;
  completedAt : Timestamp;
  remarks     : String;
}

type ChecklistResult {
  taskId      : UUID;
  title       : String;
  description : String;
  status      : String;
  dueDate     : Date;
  mandatory   : Boolean;
}

type DocumentDownloadResult {
  fileName : String;
  mimeType : String;
  content  : LargeBinary;
}

type DocumentPreviewResult {
  fileName   : String;
  mimeType   : String;
  previewUrl : String;
}

type DocumentClassificationResult {
  documentId     : UUID;
  documentType   : String;
  classification : String;
  confidence     : Decimal(5,2);
}

type AIResumeParseResult {
  employeeId      : UUID;
  documentId      : UUID;
  candidateName   : String;
  email           : String;
  phone           : String;
  skills          : LargeString;
  experienceYears : Decimal(4,2);
  summary         : LargeString;
  confidence      : Decimal(5,2);
}

type AssetHistoryResult {
  assetId        : UUID;
  employeeId     : UUID;
  employeeName   : String;
  allocationDate : Date;
  returnDate     : Date;
  status         : String;
  comments       : String;
}

type DashboardSummaryResult {
  totalEmployees       : Integer;
  activeEmployees      : Integer;
  onboardingPending    : Integer;
  onboardingCompleted  : Integer;
  assetsAvailable      : Integer;
  assetsAllocated      : Integer;
  pendingApprovals     : Integer;
  pendingDocuments     : Integer;
  totalManagers        : Integer;
  totalHR              : Integer;
  totalIT              : Integer;
  totalCandidates      : Integer;
  totalAssets          : Integer;
  employeesAddedThisMonth : Integer;
}

type CandidateDashboardResult {
  employeeId          : UUID;
  employeeName        : String;
  onboardingStatus    : String;
  onboardingProgress  : Integer;
  pendingTasks        : Integer;
  uploadedDocuments   : Integer;
  verifiedDocuments   : Integer;
  pendingDocuments    : Integer;
  allocatedAssets     : Integer;
}

type HRDashboardResult {
  totalCandidates              : Integer;
  onboardingInProgress         : Integer;
  onboardingCompleted          : Integer;
  documentsPendingVerification : Integer;
  joiningThisMonth             : Integer;
  pendingManagerApprovals      : Integer;
}

type ManagerDashboardResult {
  teamSize              : Integer;
  pendingApprovals      : Integer;
  onboardingInTeam      : Integer;
  approvedThisMonth     : Integer;
}

type ITDashboardResult {
  totalAssets             : Integer;
  availableAssets         : Integer;
  allocatedAssets         : Integer;
  assetsUnderRepair       : Integer;
  pendingAssetAllocations : Integer;
}

type OnboardingStatsResult {
  initiated   : Integer;
  inProgress  : Integer;
  completed   : Integer;
  cancelled   : Integer;
  averageDays : Decimal(5,2);
}

type AssetStatsResult {
  total     : Integer;
  available : Integer;
  allocated : Integer;
  reserved  : Integer;
  repair    : Integer;
  lost      : Integer;
}

type ApprovalStatsResult {
  pending  : Integer;
  approved : Integer;
  rejected : Integer;
  overdue  : Integer;
}

type AISummaryResult {
  employeeId : UUID;
  summary    : LargeString;
}

type AssetSuggestionResult {
  employeeId       : UUID;
  suggestedPackage : LargeString;
  reason           : LargeString;
}

type MissingDocumentsResult {
  employeeId       : UUID;
  missingDocuments : LargeString;
  completed        : Boolean;
}

type ResumeValidationResult {
  employeeId      : UUID;
  roleName        : String;
  matchScore      : Decimal(5,2);
  matchedSkills   : LargeString;
  missingSkills   : LargeString;
  recommendation  : LargeString;
}

type AIQuestionResult {
  question : String;
  answer   : LargeString;
}

type DocumentRequestResult {
  ID            : UUID;
  employeeId    : UUID;
  employeeName  : String;
  documentType  : String;
  documentName  : String;
  description   : String;
  isMandatory   : Boolean;
  requestReason : String;
  dueDate       : Date;
  remarks       : String;
  status        : String;
  requestedBy   : String;
  createdAt     : Timestamp;
  documentId    : UUID;
}
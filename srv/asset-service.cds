using onboarding from '../db/schema';
using { onboarding.common as common } from './common/types';

service AssetService @(path: '/asset-service') {

  /*
   * Asset inventory.
   *
   * IT:
   * - Full asset CRUD
   *
   * HR:
   * - Read asset data for employee onboarding visibility
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['ITRole', 'HRRole']
    },
    {
      grant : ['CREATE', 'UPDATE', 'DELETE'],
      to    : ['ITRole']
    }
  ]
  entity Assets as projection on onboarding.Asset;


  /*
   * Asset allocation records.
   *
   * Candidate:
   * - Can read own allocations
   * - Can confirm asset receipt
   *
   * IT:
   * - Can create/update allocation records
   *
   * HR:
   * - Can read allocation status
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['ITRole', 'HRRole', 'CandidateRole']
    },
    {
      grant : ['CREATE', 'UPDATE', 'DELETE'],
      to    : ['ITRole']
    }
  ]
  entity AssetAllocations as projection on onboarding.AssetAllocation;

  @restrict: [
    {
      grant : ['READ'],
      to    : ['ITRole', 'HRRole', 'CandidateRole']
    }
  ]
  entity Employees as projection on onboarding.Employee;


  /*
   * Returns assets with status = Available.
   *
   * GET /odata/v4/asset-service/AvailableAssets()
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['ITRole']
    }
  ]
  function AvailableAssets()
    returns many Assets;


  /*
   * Allocates an asset to an employee/candidate.
   *
   * POST /odata/v4/asset-service/allocateAsset
   */
  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['ITRole']
    }
  ]
  action allocateAsset(
    employeeId : UUID,
    assetId    : UUID,
    comments   : String(500)
  ) returns common.ActionResult;


  /*
   * Returns an allocated asset.
   *
   * POST /odata/v4/asset-service/returnAsset
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['ITRole']
    }
  ]
  action returnAsset(
    allocationId : UUID,
    returnDate   : Date,
    comments     : String(500)
  ) returns common.ActionResult;


  /*
   * Returns asset allocations for a specific employee.
   *
   * GET /odata/v4/asset-service/EmployeeAssets(employeeId=<uuid>)
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['CandidateRole', 'HRRole', 'ITRole']
    }
  ]
  function EmployeeAssets(
    employeeId : UUID
  ) returns many AssetAllocations;


  /*
   * Reserves an asset for an employee/candidate before final allocation.
   *
   * POST /odata/v4/asset-service/reserveAsset
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['ITRole']
    }
  ]
  action reserveAsset(
    employeeId : UUID,
    assetId    : UUID,
    comments   : String(500)
  ) returns common.ActionResult;


  /*
   * Marks asset as under repair.
   *
   * POST /odata/v4/asset-service/markAssetUnderRepair
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['ITRole']
    }
  ]
  action markAssetUnderRepair(
    assetId : UUID,
    reason  : String(500)
  ) returns common.ActionResult;


  /*
   * Marks asset as lost.
   *
   * POST /odata/v4/asset-service/markAssetLost
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['ITRole']
    }
  ]
  action markAssetLost(
    assetId : UUID,
    reason  : String(500)
  ) returns common.ActionResult;


  /*
   * Returns allocation history for an asset.
   *
   * GET /odata/v4/asset-service/AssetHistory(assetId=<uuid>)
   */
  @restrict: [
    {
      grant : ['READ'],
      to    : ['ITRole', 'HRRole']
    }
  ]
  function AssetHistory(
    assetId : UUID
  ) returns many common.AssetHistoryResult;


  /*
   * Candidate confirms asset receipt.
   *
   * POST /odata/v4/asset-service/confirmAssetReceipt
   */
  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['CandidateRole']
    }
  ]
  action confirmAssetReceipt(
    allocationId : UUID,
    comments     : String(500)
  ) returns common.ActionResult;

  @restrict: [
    {
      grant : ['READ'],
      to    : ['ITRole', 'HRRole', 'ManagerRole', 'CandidateRole']
    }
  ]
  entity AssetTypes as projection on onboarding.AssetType;

  @restrict: [
    {
      grant : ['READ'],
      to    : ['ITRole', 'HRRole', 'ManagerRole', 'CandidateRole']
    }
  ]
  entity AssetRequests as projection on onboarding.AssetRequest;

  @restrict: [
    {
      grant : ['READ'],
      to    : ['ITRole', 'HRRole', 'ManagerRole', 'CandidateRole']
    }
  ]
  entity AssetRequestItems as projection on onboarding.AssetRequestItem;

  @restrict: [
    {
      grant : ['READ'],
      to    : ['ITRole', 'HRRole']
    }
  ]
  entity AssetHistories as projection on onboarding.AssetHistory;

  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['ManagerRole']
    }
  ]
  action createAssetRequest(
    employeeId    : UUID,
    justification : String(500),
    requiredDate  : Date,
    items         : many {
      assetType_code : String(50);
      quantity       : Integer;
    }
  ) returns common.ActionResult;

  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['ITRole']
    }
  ]
  action reviewRequestItem(
    itemId   : UUID,
    status   : String(30), // Approved, Rejected
    comments : String(500)
  ) returns common.ActionResult;

  @restrict: [
    {
      grant : ['CREATE'],
      to    : ['ITRole']
    }
  ]
  action allocateRequestedAsset(
    itemId             : UUID,
    assetId            : UUID,
    expectedReturnDate : Date,
    remarks            : String(500)
  ) returns common.ActionResult;

  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['ITRole']
    }
  ]
  action handOverAsset(
    allocationId : UUID
  ) returns common.ActionResult;

  @restrict: [
    {
      grant : ['UPDATE'],
      to    : ['CandidateRole']
    }
  ]
  action confirmAssetReceiptWithIssue(
    allocationId : UUID,
    status       : String(30), // Active, IssueReported
    issueType    : String(50), // WrongAsset, DamagedAsset, MissingAccessories, IncorrectSerial, DefectiveHardware, Other
    issueDetails : String(500),
    comments     : String(500)
  ) returns common.ActionResult;

}
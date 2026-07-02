using onboarding from '../db/schema';

service MasterDataService @(path: '/master-data-service') {

  /*
   * Departments
   *
   * Used in:
   * - Employee creation
   * - Candidate profile
   * - Manager mapping
   * - Dashboard filters
   */
  @readonly
  @restrict: [{
    grant: ['READ'],
    to   : [
      'CandidateRole',
      'HRRole',
      'ManagerRole',
      'ITRole',
      'AuditorRole'
    ]
  }]
  entity Departments   as projection on onboarding.Department;


  /*
   * Document Types
   *
   * Examples:
   * - RESUME
   * - ID_PROOF
   * - OFFER_LETTER
   * - EDUCATION_CERTIFICATE
   * - EXPERIENCE_LETTER
   */
  @readonly
  @restrict: [{
    grant: ['READ'],
    to   : [
      'CandidateRole',
      'HRRole',
      'ManagerRole',
      'ITRole',
      'AuditorRole'
    ]
  }]
  entity DocumentTypes as projection on onboarding.DocumentType;


  /*
   * Asset Types
   *
   * Examples:
   * - LAPTOP
   * - MONITOR
   * - KEYBOARD
   * - MOUSE
   * - ID_CARD
   * - ACCESS_CARD
   */
  @readonly
  @restrict: [{
    grant: ['READ'],
    to   : [
      'CandidateRole',
      'HRRole',
      'ManagerRole',
      'ITRole',
      'AuditorRole'
    ]
  }]
  entity AssetTypes    as projection on onboarding.AssetType;


  /*
   * Designations
   *
   * Examples:
   * - DEVELOPER
   * - SENIOR_DEVELOPER
   * - CONSULTANT
   * - MANAGER
   * - ARCHITECT
   */
  @readonly
  @restrict: [{
    grant: ['READ'],
    to   : [
      'CandidateRole',
      'HRRole',
      'ManagerRole',
      'ITRole',
      'AuditorRole'
    ]
  }]
  entity Designations  as projection on onboarding.Designation;


  /*
   * Locations
   *
   * Examples:
   * - HYDERABAD
   * - BENGALURU
   * - PUNE
   * - REMOTE
   */
  @readonly
  @restrict: [{
    grant: ['READ'],
    to   : [
      'CandidateRole',
      'HRRole',
      'ManagerRole',
      'ITRole',
      'AuditorRole'
    ]
  }]
  entity Locations     as projection on onboarding.Location;


  /*
   * Countries
   *
   * Used in:
   * - Candidate address form
   * - Employee profile
   * - Location/address value helps
   */
  @readonly
  @restrict: [{
    grant: ['READ'],
    to   : [
      'CandidateRole',
      'HRRole',
      'ManagerRole',
      'ITRole',
      'AuditorRole'
    ]
  }]
  entity Countries     as projection on onboarding.Country;


  /*
   * Active Departments
   *
   * Note:
   * Your current Department entity does not have an "active" field.
   * So this function returns all departments.
   */
  @restrict: [{
    grant: ['READ'],
    to   : [
      'CandidateRole',
      'HRRole',
      'ManagerRole',
      'ITRole',
      'AuditorRole'
    ]
  }]
  function ActiveDepartments()   returns many Departments;


  /*
   * Active Document Types
   *
   * Returns only document types where active = true.
   */
  @restrict: [{
    grant: ['READ'],
    to   : [
      'CandidateRole',
      'HRRole',
      'ManagerRole',
      'ITRole',
      'AuditorRole'
    ]
  }]
  function ActiveDocumentTypes() returns many DocumentTypes;


  /*
   * Active Asset Types
   *
   * Returns only asset types where active = true.
   */
  @restrict: [{
    grant: ['READ'],
    to   : [
      'CandidateRole',
      'HRRole',
      'ManagerRole',
      'ITRole',
      'AuditorRole'
    ]
  }]
  function ActiveAssetTypes()    returns many AssetTypes;


  /*
   * Active Designations
   *
   * Returns only designations where active = true.
   */
  @restrict: [{
    grant: ['READ'],
    to   : [
      'CandidateRole',
      'HRRole',
      'ManagerRole',
      'ITRole',
      'AuditorRole'
    ]
  }]
  function ActiveDesignations()  returns many Designations;


  /*
   * Active Locations
   *
   * Returns only locations where active = true.
   */
  @restrict: [{
    grant: ['READ'],
    to   : [
      'CandidateRole',
      'HRRole',
      'ManagerRole',
      'ITRole',
      'AuditorRole'
    ]
  }]
  function ActiveLocations()     returns many Locations;


  /*
   * Active Countries
   *
   * Returns only countries where active = true.
   */
  @restrict: [{
    grant: ['READ'],
    to   : [
      'CandidateRole',
      'HRRole',
      'ManagerRole',
      'ITRole',
      'AuditorRole'
    ]
  }]
  function ActiveCountries()     returns many Countries;

}

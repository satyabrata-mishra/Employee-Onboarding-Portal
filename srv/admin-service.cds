using onboarding from '../db/schema';

service AdminService @(path: '/admin-service') {
  entity Employees as projection on onboarding.Employee;
  entity Departments as projection on onboarding.Department;
  entity Designations as projection on onboarding.Designation;
  entity Locations as projection on onboarding.Location;
}

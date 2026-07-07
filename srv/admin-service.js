const cds = require('@sap/cds');
const crypto = require('crypto');

function hashPassword(password) {
  if (!password) return null;
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

module.exports = cds.service.impl(async function () {
  const { Employees } = this.entities;

  // Hash password before employee creation
  this.before('CREATE', 'Employees', async req => {
    const data = req.data;
    if (!data.employeeId) {
      data.employeeId = `EMP-${Math.floor(100000 + Math.random() * 900000)}`;
    }
    if (!data.userId) {
      const first = (data.firstName || '').replace(/\s+/g, '').toLowerCase();
      const last = (data.lastName || '').replace(/\s+/g, '').toLowerCase();
      data.userId = `${first}${last}`;
    }
    // Automatically generate company email address
    const numericPart = (data.employeeId || '').replace(/[^0-9]/g, '');
    const cleanFirst = (data.firstName || '').toLowerCase().replace(/\s+/g, '');
    const cleanLast = (data.lastName || '').toLowerCase().replace(/\s+/g, '');
    const firstLetterOfLast = cleanLast.charAt(0);
    data.email = `${cleanFirst}${firstLetterOfLast}.${numericPart}@nexus360.com`;

    // Generate deterministic default password: EmployeeID@LastName
    const defaultPassword = `${data.employeeId}@${data.lastName || 'Portal'}`;
    data.password = hashPassword(defaultPassword);
    data.isFirstLogin = true;
  });

  // Hash password before employee update if a new password is provided
  this.before('UPDATE', 'Employees', async req => {
    const data = req.data;
    if (data.password) {
      data.password = hashPassword(data.password);
    }
  });

  // Exclude password from OData READ responses
  this.after('READ', 'Employees', each => {
    if (Array.isArray(each)) {
      each.forEach(emp => {
        delete emp.password;
      });
    } else if (each) {
      delete each.password;
    }
  });
});

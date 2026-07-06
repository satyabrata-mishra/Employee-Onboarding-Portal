const cds = require('@sap/cds');

module.exports = function custom_auth(options) {
  const { privileged } = cds.User;
  
  return async function custom_auth_middleware(req, res, next) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Basic ')) {
      try {
        const credentials = Buffer.from(authHeader.substring(6), 'base64').toString('ascii');
        const [username] = credentials.split(':');
        const user = username.trim();
        const userLower = user.toLowerCase();
        
        let roles = [];
        
        // 1. Dynamic check in database for employees/candidates to resolve their actual profiles
        if (cds.db && cds.db.model) {
          const EmployeeEntity = cds.db.model.definitions['onboarding.Employee'];
          if (EmployeeEntity) {
            const dbUser = await cds.db.run(
              SELECT.one.from(EmployeeEntity)
                .where('lower(userId) =', userLower, 'or lower(employeeId) =', userLower)
            );
            
            if (dbUser) {
              const roleVal = dbUser.role; // e.g. HR, Manager, IT, Candidate
              if (roleVal === 'HR') roles = ['HRRole'];
              else if (roleVal === 'Manager') roles = ['ManagerRole'];
              else if (roleVal === 'IT') roles = ['ITRole'];
              else if (roleVal === 'Candidate') roles = ['CandidateRole'];
              else if (roleVal === 'Auditor') roles = ['AuditorRole'];
              
              if (roles.length > 0) {
                req.user = new cds.User({
                  id: dbUser.userId || dbUser.employeeId,
                  roles: roles,
                  attr: {
                    name: `${dbUser.firstName} ${dbUser.lastName}`,
                    given_name: dbUser.firstName,
                    family_name: dbUser.lastName,
                    email: dbUser.email
                  }
                });
                return next();
              }
            }
          }
        }

        // 2. Static check for default mock users to guarantee backward compatibility
        if (userLower === 'hr') roles = ['HRRole'];
        else if (userLower === 'manager') roles = ['ManagerRole'];
        else if (userLower === 'it') roles = ['ITRole'];
        else if (userLower === 'candidate') roles = ['CandidateRole'];
        else if (userLower === 'auditor') roles = ['AuditorRole'];
        
        if (roles.length > 0) {
          req.user = new cds.User({
            id: userLower,
            roles: roles,
            attr: {
              name: userLower.charAt(0).toUpperCase() + userLower.slice(1)
            }
          });
          return next();
        }
      } catch (e) {
        console.error('Error in custom-auth.js custom authentication middleware:', e);
      }
    }
    
    // Default fallback to privileged superuser (like dummy auth)
    req.user = privileged;
    next();
  };
};

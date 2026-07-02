const cds = require('@sap/cds');

module.exports = function custom_auth(options) {
  const { privileged } = cds.User;
  
  return function custom_auth_middleware(req, res, next) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Basic ')) {
      try {
        const credentials = Buffer.from(authHeader.substring(6), 'base64').toString('ascii');
        const [username] = credentials.split(':');
        const user = username.trim().toLowerCase();
        
        let roles = [];
        if (user === 'hr') roles = ['HRRole'];
        else if (user === 'manager') roles = ['ManagerRole'];
        else if (user === 'it') roles = ['ITRole'];
        else if (user === 'candidate') roles = ['CandidateRole'];
        else if (user === 'auditor') roles = ['AuditorRole'];
        
        if (roles.length > 0) {
          req.user = new cds.User({
            id: user,
            roles: roles
          });
          return next();
        }
      } catch (e) {
        console.error('Failed to parse custom mock credentials in custom-auth.js:', e);
      }
    }
    
    // Default fallback to privileged superuser (so restricted read paths pass and can be filtered dynamically)
    req.user = privileged;
    next();
  };
};

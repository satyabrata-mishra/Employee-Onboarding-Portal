/* ==========================================================================
   HR Dashboard Components
   ========================================================================== */

const PREDEFINED_DOC_TEMPLATES = [
  { code: 'AADHAAR', name: 'Aadhaar Card', desc: 'Government ID card of India', mandatory: true },
  { code: 'PAN', name: 'PAN Card', desc: 'Permanent Account Number card', mandatory: true },
  { code: 'PASSPORT', name: 'Passport', desc: 'International travel document', mandatory: false },
  { code: 'RESUME', name: 'Resume', desc: 'Professional CV / resume', mandatory: true },
  { code: 'OFFER_LETTER', name: 'Offer Letter', desc: 'Signed offer letter', mandatory: true },
  { code: 'EDUCATION', name: 'Educational Certificates', desc: 'Degree/highest qualification certificates', mandatory: true },
  { code: 'EXPERIENCE', name: 'Experience Certificates', desc: 'Relieving / experience letters', mandatory: false },
  { code: 'BANK_PASSBOOK', name: 'Bank Passbook', desc: 'Bank account front page copy', mandatory: true },
  { code: 'CANCELLED_CHEQUE', name: 'Cancelled Cheque', desc: 'Cancelled cheque leaf', mandatory: false },
  { code: 'PHOTO', name: 'Passport Photograph', desc: 'Recent passport-sized photo', mandatory: true },
  { code: 'ADDRESS_PROOF', name: 'Address Proof', desc: 'Electricity bill or utility bill', mandatory: false },
  { code: 'CUSTOM', name: 'Other Custom Document', desc: 'Request any custom document', mandatory: true }
];

let localHREmployees = [];
let localHRManagers = [];
let hrSelectedEmployeeId = null;

// 1. HR Dashboard View
async function renderHRDashboard(container) {
  container.innerHTML = renderDashboardSkeleton();
  
  try {
    const [employees, processes, notifications] = await Promise.all([
      apiCall('/employee-service/Employees'),
      apiCall('/onboarding-service/OnboardingProcesses?$expand=employee'),
      apiCall('/notification-service/MyNotifications()')
    ]);

    // Scoped to candidates managed by this HR
    const candidates = employees;

    const createdCount = candidates.filter(e => e.status === 'Created' || !e.status || e.status === 'Draft').length;
    const pendingCount = candidates.filter(e => e.status === 'Documents Pending').length;
    const submittedCount = candidates.filter(e => e.status === 'Documents Submitted').length;
    const reviewCount = candidates.filter(e => e.status === 'Documents Under Review').length;
    const approvedCount = candidates.filter(e => e.status === 'Approved').length;
    const managerAssignedCount = candidates.filter(e => e.status === 'Manager Assigned').length;
    const completedCount = candidates.filter(e => e.status === 'Active Employee' || e.status === 'Active').length;

    let pipelineRows = '';
    if (processes.length === 0) {
      pipelineRows = `<tr><td colspan="6" class="notif-empty">No active onboarding pipelines.</td></tr>`;
    } else {
      processes.forEach(proc => {
        let statusBadge = 'low';
        if (proc.status === 'Completed') statusBadge = 'success';
        if (proc.status === 'InProgress') statusBadge = 'medium';
        
        let gates = [];
        if (proc.hrCompleted) gates.push('<span style="color:var(--success)">HR ✔</span>');
        else gates.push('<span style="color:var(--text-muted)">HR ⏳</span>');
        
        if (proc.managerApproved) gates.push('<span style="color:var(--success)">Mgr ✔</span>');
        else gates.push('<span style="color:var(--text-muted)">Mgr ⏳</span>');
        
        if (proc.itCompleted) gates.push('<span style="color:var(--success)">IT ✔</span>');
        else gates.push('<span style="color:var(--text-muted)">IT ⏳</span>');

        pipelineRows += `
          <tr>
            <td><strong>${proc.employee?.firstName || ''} ${proc.employee?.lastName || ''}</strong></td>
            <td><code>${proc.employee?.employeeId || 'N/A'}</code></td>
            <td><span class="badge badge-${statusBadge}">${proc.status}</span></td>
            <td>
              <div class="progress-bar-container" style="height: 6px; width: 100px; display:inline-block; margin-right:8px;">
                <div class="progress-bar" style="width: ${proc.progress}%"></div>
              </div>
              <strong>${proc.progress}%</strong>
            </td>
            <td><div style="display:flex; gap:10px;">${gates.join(' | ')}</div></td>
            <td>
              ${proc.status !== 'Completed' ? `
                <button class="btn-primary" style="padding: 4px 10px; font-size: 0.72rem;" onclick="triggerCompleteHRStep('${proc.ID}')">
                  Approve HR Stage
                </button>
              ` : '<span style="color:var(--success); font-weight:600;">Finished</span>'}
            </td>
          </tr>
        `;
      });
    }

    const greeting = getGreeting();
    const hrName = state.userProfile?.name || 'HR Specialist';

    container.innerHTML = `
      <!-- Greeting Banner -->
      <div class="greeting-banner">
        <div>
          <h1>${greeting}, ${hrName}!</h1>
          <p>HR Management Console. Review active onboarding pipelines, verify candidate documentation, and assign reporting managers.</p>
        </div>
        <div style="font-size: 2.5rem;">💼</div>
      </div>

      <!-- Quick Actions Grid Section -->
      <div class="glass-panel" style="margin-bottom: 24px;">
        <div class="panel-header" style="margin-bottom: 16px;">
          <h2><i data-lucide="zap" style="display:inline; margin-right:8px; width: 18px; height: 18px; color: var(--primary);"></i> HR Command Shortcuts</h2>
        </div>
        <div class="quick-actions-grid">
          <div class="quick-action-btn" onclick="state.currentPage='candidates'; loadView();">
            <i data-lucide="user-plus"></i>
            <span>Add Employee</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='candidates'; loadView();">
            <i data-lucide="git-merge"></i>
            <span>Assign Manager</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='candidates'; loadView();">
            <i data-lucide="file-text"></i>
            <span>Request Docs</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='documents'; loadView();">
            <i data-lucide="file-check"></i>
            <span>Review Docs</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='candidates'; loadView();">
            <i data-lucide="search"></i>
            <span>Search Employees</span>
          </div>
        </div>
      </div>

      <!-- Onboarding Funnel Progress Indicators -->
      <div style="margin-bottom:2rem;">
        <h2 style="margin-bottom:14px; font-size:1.25rem;">Onboarding Pipelines Status Funnel</h2>
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap:12px;">
          
          <div class="glass-panel stat-card" style="border-top:3px solid var(--text-muted); padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${createdCount}</span>
              <span class="stat-label">Created</span>
            </div>
          </div>

          <div class="glass-panel stat-card" style="border-top:3px solid var(--warning); padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${pendingCount}</span>
              <span class="stat-label">Docs Pending</span>
            </div>
          </div>

          <div class="glass-panel stat-card" style="border-top:3px solid var(--info); padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${submittedCount}</span>
              <span class="stat-label">Docs Submitted</span>
            </div>
          </div>

          <div class="glass-panel stat-card" style="border-top:3px solid var(--primary); padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${reviewCount}</span>
              <span class="stat-label">Under Review</span>
            </div>
          </div>

          <div class="glass-panel stat-card" style="border-top:3px solid var(--success); padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${approvedCount}</span>
              <span class="stat-label">Approved</span>
            </div>
          </div>

          <div class="glass-panel stat-card" style="border-top:3px solid var(--secondary); padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${managerAssignedCount}</span>
              <span class="stat-label">Mgr Assigned</span>
            </div>
          </div>

          <div class="glass-panel stat-card" style="border-top:3px solid #10b981; padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${completedCount}</span>
              <span class="stat-label">Completed</span>
            </div>
          </div>

        </div>
      </div>

      <!-- Main Columns: Milestone Pipelines & Widgets -->
      <div class="dashboard-grid-layout">
        
        <!-- Left: Pipelines Checklist Table -->
        <div class="glass-panel">
          <div class="panel-header" style="border-bottom: var(--glass-border); padding-bottom: 12px; margin-bottom: 20px;">
            <h2>Active Milestone Pipelines</h2>
          </div>
          <div class="premium-table-wrapper" style="margin-top: 0;">
            <table class="premium-table">
              <thead>
                <tr>
                  <th>Candidate Name</th>
                  <th>Employee ID</th>
                  <th>Overall Status</th>
                  <th>Progress</th>
                  <th>Workflow Stage Milestones</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${pipelineRows}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Right: Activity Feed, Alerts & Announcements -->
        <div style="display:flex; flex-direction:column; gap:24px;">
          ${renderActivityTimeline(notifications)}
          ${renderNotificationsPanel(notifications)}
          ${renderAnnouncementSection('hr')}
        </div>

      </div>
    `;

    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error</h2><p>${err.message}</p></div>`;
  }
}

// Approve HR Step action
async function triggerCompleteHRStep(onboardingId) {
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    await apiCall('/onboarding-service/completeHRStep', {
      method: 'POST',
      body: { onboardingId }
    });
    showToast('HR Milestone approved successfully!', 'success');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// 2. Candidates Directory View
async function renderHRCandidates(container) {
  try {
    const [employees, departments, managers] = await Promise.all([
      apiCall('/employee-service/Employees?$expand=department,designation,location,manager'),
      apiCall('/master-data-service/Departments'),
      apiCall("/employee-service/Employees?$filter=role eq 'Manager'")
    ]);

    localHREmployees = employees;
    localHRManagers = managers;

    // Render filter bar and candidate table shell
    container.innerHTML = `
      <div class="glass-panel" style="margin-bottom:1.5rem; padding: 20px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:12px;">
          <h2 style="margin:0;">Candidates Directory</h2>
          <button class="btn-primary" onclick="showCreateCandidateModal()">
            <i data-lucide="user-plus"></i> Add New Candidate
          </button>
        </div>

        <!-- Directory Filters -->
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap:12px;">
          <div class="form-group" style="margin:0;">
            <label style="font-size:0.75rem; margin-bottom:4px; font-weight:600;">Search Name or ID</label>
            <input type="text" id="filter-search" class="form-control" placeholder="Search..." oninput="applyHRCandidateFilters()" style="padding:8px;" />
          </div>
          <div class="form-group" style="margin:0;">
            <label style="font-size:0.75rem; margin-bottom:4px; font-weight:600;">Department</label>
            <select id="filter-dept" class="form-control" onchange="applyHRCandidateFilters()" style="padding:8px;">
              <option value="">All Departments</option>
              ${departments.map(d => `<option value="${d.ID}">${d.name}</option>`).join('')}
            </select>
          </div>
          <div class="form-group" style="margin:0;">
            <label style="font-size:0.75rem; margin-bottom:4px; font-weight:600;">Assigned Manager</label>
            <select id="filter-manager" class="form-control" onchange="applyHRCandidateFilters()" style="padding:8px;">
              <option value="">All Managers</option>
              ${managers.map(m => `<option value="${m.ID}">${m.firstName} ${m.lastName}</option>`).join('')}
            </select>
          </div>
          <div class="form-group" style="margin:0;">
            <label style="font-size:0.75rem; margin-bottom:4px; font-weight:600;">Onboarding Status</label>
            <select id="filter-status" class="form-control" onchange="applyHRCandidateFilters()" style="padding:8px;">
              <option value="">All Statuses</option>
              <option value="Created">Created</option>
              <option value="Documents Pending">Documents Pending</option>
              <option value="Documents Submitted">Documents Submitted</option>
              <option value="Documents Under Review">Documents Under Review</option>
              <option value="Approved">Approved</option>
              <option value="Manager Assigned">Manager Assigned</option>
              <option value="Active Employee">Active Employee</option>
            </select>
          </div>
          <div class="form-group" style="margin:0;">
            <label style="font-size:0.75rem; margin-bottom:4px; font-weight:600;">Joining Date</label>
            <input type="date" id="filter-date" class="form-control" onchange="applyHRCandidateFilters()" style="padding:8px;" />
          </div>
        </div>
      </div>

      <div class="glass-panel">
        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Full Name</th>
                <th>Employee ID</th>
                <th>Email Address</th>
                <th>Department / Designation</th>
                <th>Assigned Manager</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="hr-candidates-tbody">
              <!-- Filled dynamically by applyHRCandidateFilters() -->
            </tbody>
          </table>
        </div>
      </div>

      <!-- Add Candidate Modal -->
      <div class="modal-overlay" id="candidate-modal-overlay" onclick="if(event.target === this) hideCreateCandidateModal()">
        <div class="modal" style="max-width:500px;">
          <div class="modal-header">
            <h3>Add New Candidate</h3>
            <button class="icon-btn" onclick="hideCreateCandidateModal()"><i data-lucide="x"></i></button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label for="c-firstname">First Name *</label>
              <input type="text" id="c-firstname" class="form-control" placeholder="Alice" required />
            </div>
            <div class="form-group">
              <label for="c-lastname">Last Name *</label>
              <input type="text" id="c-lastname" class="form-control" placeholder="Smith" required />
            </div>
            <div class="form-group">
              <label for="c-phone">Phone Number</label>
              <div style="display: flex; gap: 8px;">
                <select id="c-phone-code" class="form-control" style="width: 100px; flex-shrink: 0;">
                  <option value="+91">🇮🇳 +91</option>
                  <option value="+1">🇺🇸 +1</option>
                  <option value="+44">🇬🇧 +44</option>
                  <option value="+49">🇩🇪 +49</option>
                  <option value="+65">🇸🇬 +65</option>
                  <option value="+61">🇦🇺 +61</option>
                </select>
                <input type="text" id="c-phone" class="form-control" placeholder="9999999999" style="flex-grow: 1;" />
              </div>
            </div>
            <div class="form-group">
              <label for="c-date">Joining Date *</label>
              <input type="date" id="c-date" class="form-control" required />
            </div>
            <div class="form-group">
              <label for="c-dept">Department</label>
              <select id="c-dept" class="form-control">
                <!-- Dynamically populated -->
              </select>
            </div>
            <div class="form-group">
              <label for="c-role">Designation / Target Role</label>
              <select id="c-role" class="form-control">
                <!-- Dynamically populated -->
              </select>
            </div>
            <div class="form-group">
              <label for="c-country">Country *</label>
              <select id="c-country" class="form-control" required>
                <option value="">Select Country</option>
                <option value="India">🇮🇳 India</option>
                <option value="United States">🇺🇸 United States</option>
                <option value="United Kingdom">🇬🇧 United Kingdom</option>
                <option value="Germany">🇩🇪 Germany</option>
                <option value="Singapore">🇸🇬 Singapore</option>
                <option value="Australia">🇦🇺 Australia</option>
                <option value="Canada">🇨🇦 Canada</option>
                <option value="Global">Global</option>
              </select>
            </div>
            <div class="form-group">
              <label for="c-location">City / Office Location *</label>
              <select id="c-location" class="form-control" required>
                <option value="">Select City / Office</option>
              </select>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-secondary" onclick="hideCreateCandidateModal()">Cancel</button>
            <button class="btn-primary" onclick="triggerCreateCandidate()">Create Candidate</button>
          </div>
        </div>
      </div>

      <!-- Assign Manager Modal -->
      <div class="modal-overlay" id="hr-assign-manager-modal" onclick="if(event.target === this) hideHRAssignManagerModal()">
        <div class="modal" style="max-width:400px;">
          <div class="modal-header">
            <h3>Assign Reporting Manager</h3>
            <button class="icon-btn" onclick="hideHRAssignManagerModal()"><i data-lucide="x"></i></button>
          </div>
          <div class="modal-body">
            <input type="hidden" id="assign-mgr-candidate-id" />
            <div class="form-group">
              <label>Candidate Name</label>
              <input type="text" id="assign-mgr-candidate-name" class="form-control" disabled />
            </div>
            <div class="form-group">
              <label for="assign-mgr-select">Choose Manager *</label>
              <select id="assign-mgr-select" class="form-control">
                <option value="">— Select Manager —</option>
                ${managers.map(m => `<option value="${m.ID}">${m.firstName} ${m.lastName} (${m.employeeId})</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-secondary" onclick="hideHRAssignManagerModal()">Cancel</button>
            <button class="btn-primary" onclick="triggerAssignReportingManagerSubmit()">Assign Manager</button>
          </div>
        </div>
      </div>
    `;

    applyHRCandidateFilters();
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading candidates</h2><p>${err.message}</p></div>`;
  }
}

// Local Candidate Filter Handler
function applyHRCandidateFilters() {
  const tbody = document.getElementById('hr-candidates-tbody');
  if (!tbody) return;

  const searchText = document.getElementById('filter-search').value.toLowerCase();
  const deptId = document.getElementById('filter-dept').value;
  const managerId = document.getElementById('filter-manager').value;
  const status = document.getElementById('filter-status').value;
  const joinDate = document.getElementById('filter-date').value;

  const filtered = localHREmployees.filter(emp => {
    // 1. Search text match
    const fullName = `${emp.firstName || ''} ${emp.lastName || ''}`.toLowerCase();
    const matchesSearch = !searchText || fullName.includes(searchText) || (emp.employeeId || '').toLowerCase().includes(searchText);

    // 2. Department match
    const matchesDept = !deptId || emp.department_ID === deptId;

    // 3. Manager match
    const matchesMgr = !managerId || emp.manager_ID === managerId;

    // 4. Status match
    const matchesStatus = !status || emp.status === status || (status === 'Created' && !emp.status);

    // 5. Joining Date match
    const matchesDate = !joinDate || emp.dateOfJoining === joinDate;

    return matchesSearch && matchesDept && matchesMgr && matchesStatus && matchesDate;
  });

  let rowsHtml = '';
  if (filtered.length === 0) {
    rowsHtml = `<tr><td colspan="7" class="notif-empty">No matching candidates found.</td></tr>`;
  } else {
    filtered.forEach(emp => {
      let statusBadge = 'low';
      if (emp.status === 'Active Employee' || emp.status === 'Active') statusBadge = 'success';
      else if (emp.status === 'Approved') statusBadge = 'success';
      else if (emp.status === 'Manager Assigned') statusBadge = 'secondary';
      else if (emp.status === 'Documents Pending') statusBadge = 'medium';
      else if (emp.status === 'Documents Under Review') statusBadge = 'medium';
      else if (emp.status === 'Corrections Requested') statusBadge = 'high';
      else if (emp.status === 'Created') statusBadge = 'low';

      let managerVal = 'Unassigned';
      if (emp.manager) {
        managerVal = `<strong>${emp.manager.firstName} ${emp.manager.lastName}</strong>`;
      }

      let actions = `<button class="btn-primary" style="padding: 4px 8px; font-size: 0.7rem; background-color: var(--primary);" onclick="triggerRequestDocForCandidate('${emp.ID}')"><i data-lucide="file-plus" style="width:10px;height:10px;"></i> Req Doc</button>`;
      
      // If candidate is Approved or has no manager assigned, allow manager assignment
      if (emp.status === 'Approved' || !emp.manager_ID) {
        actions += `
          <button class="btn-primary" style="padding: 4px 8px; font-size: 0.7rem; background-color: var(--warning); color: #000;" onclick="showHRAssignManagerModal('${emp.ID}', '${emp.firstName} ${emp.lastName}')">
            Assign Mgr
          </button>
        `;
      }

      // If status is Manager Assigned or Approved, allow HR completion
      if (emp.status === 'Manager Assigned' || emp.status === 'Approved') {
        actions += `
          <button class="btn-primary" style="padding: 4px 8px; font-size: 0.7rem; background-color: #10b981;" onclick="triggerActivateCandidate('${emp.ID}')">
            Complete
          </button>
        `;
      }

      actions += `
        <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.7rem; color:var(--error); border-color:rgba(239,68,68,0.25);" onclick="triggerDeactivateCandidate('${emp.ID}')">
          Deactivate
        </button>
      `;

      rowsHtml += `
        <tr>
          <td><strong>${emp.firstName} ${emp.lastName}</strong></td>
          <td><code>${emp.employeeId || 'N/A'}</code></td>
          <td>${emp.email}</td>
          <td>${emp.designation?.name || emp.role || 'N/A'} <span style="font-size:0.75rem; color:var(--text-muted); display:block;">${emp.department?.name || ''}</span></td>
          <td>${managerVal}</td>
          <td><span class="badge badge-${statusBadge}">${emp.status || 'Created'}</span></td>
          <td><div style="display:flex; gap:6px; flex-wrap:wrap;">${actions}</div></td>
        </tr>
      `;
    });
  }

  tbody.innerHTML = rowsHtml;
  lucide.createIcons();
}

// Modal controls for manager assignment
function showHRAssignManagerModal(employeeId, fullName) {
  document.getElementById('assign-mgr-candidate-id').value = employeeId;
  document.getElementById('assign-mgr-candidate-name').value = fullName;
  document.getElementById('assign-mgr-select').value = '';
  document.getElementById('hr-assign-manager-modal').classList.add('show');
  lucide.createIcons();
}
function hideHRAssignManagerModal() {
  document.getElementById('hr-assign-manager-modal').classList.remove('show');
}

// Submit manager assignment
async function triggerAssignReportingManagerSubmit() {
  const employeeId = document.getElementById('assign-mgr-candidate-id').value;
  const managerId = document.getElementById('assign-mgr-select').value;

  if (!employeeId || !managerId) {
    showToast('Please select a reporting manager.', 'error');
    return;
  }

  hideHRAssignManagerModal();
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';

  try {
    await apiCall('/employee-service/assignReportingManager', {
      method: 'POST',
      body: { employeeId, managerId }
    });
    showToast('Reporting manager assigned successfully! Status transitioned to Manager Assigned.', 'success');
    await loadView();
  } catch (err) {
    showToast(err.message || 'Failed to assign reporting manager.', 'error');
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Set selected candidate and redirect to request document modal in Documents View
function triggerRequestDocForCandidate(empId) {
  hrSelectedEmployeeId = empId;
  state.currentPage = 'documents';
  loadView().then(() => {
    showRequestDocModal();
  });
}

async function hrLoadDropdownData() {
  if (window.hrMasterData) return;
  try {
    const [locations, departments, designations] = await Promise.all([
      apiCall('/employee-service/Locations'),
      apiCall('/employee-service/Departments'),
      apiCall('/employee-service/Designations')
    ]);
    window.hrMasterData = {
      locations: locations || [],
      departments: departments || [],
      designations: designations || []
    };
  } catch (err) {
    console.error('Failed to load master data for HR candidate form:', err);
    window.hrMasterData = { locations: [], departments: [], designations: [] };
  }
}

function hrUpdateDesignationDropdown(deptId, selectedDesigCode = '') {
  const cRole = document.getElementById('c-role');
  if (!cRole) return;
  cRole.innerHTML = '<option value="">None</option>';
  
  const depts = window.hrMasterData?.departments || [];
  const dept = depts.find(d => d.ID === deptId);
  const deptName = dept ? dept.name : '';
  
  const designations = window.hrMasterData?.designations || [];
  let filtered = [];
  
  // Implicitly filter by role = 'Candidate'
  const role = 'Candidate';
  
  if (deptName === 'Human Resources') {
    if (role === 'Manager') {
      filtered = designations.filter(d => d.code === 'SR_HR_MGR' || d.code === 'HR');
    } else {
      filtered = designations.filter(d => ['HR_EXE', 'HR_ASC', 'HR_LEAD'].includes(d.code));
    }
  } else if (deptName === 'IT') {
    if (role === 'Manager') {
      filtered = designations.filter(d => d.code === 'SYS_ADMIN' || d.code === 'IT');
    } else {
      filtered = designations.filter(d => ['IT_L1', 'IT_L2', 'NET_ENG', 'DEVOP_ENG'].includes(d.code));
    }
  } else if (deptName === 'Engineering') {
    if (role === 'Manager') {
      filtered = designations.filter(d => ['ENG_MGR', 'MGR'].includes(d.code));
    } else {
      filtered = designations.filter(d => ['DEV', 'SDEV', 'QA_ENG', 'PROD_OWN'].includes(d.code));
    }
  } else if (deptName === 'Sales') {
    if (role === 'Manager') {
      filtered = designations.filter(d => d.code === 'SALES_MGR');
    } else {
      filtered = designations.filter(d => ['SALES_EXE', 'SALES_REP'].includes(d.code));
    }
  } else if (deptName === 'Marketing') {
    if (role === 'Manager') {
      filtered = designations.filter(d => d.code === 'MKT_MGR');
    } else {
      filtered = designations.filter(d => ['MKT_SPEC', 'MKT_ASC'].includes(d.code));
    }
  } else if (deptName === 'Finance') {
    if (role === 'Manager') {
      filtered = designations.filter(d => d.code === 'FIN_MGR');
    } else {
      filtered = designations.filter(d => ['FIN_ANALYST', 'ACCOUNTANT'].includes(d.code));
    }
  } else if (deptName === 'Operations') {
    if (role === 'Manager') {
      filtered = designations.filter(d => d.code === 'OPS_MGR');
    } else {
      filtered = designations.filter(d => ['OPS_ASC', 'OPS_ANALYST'].includes(d.code));
    }
  } else {
    filtered = designations;
  }
  
  filtered.forEach(desig => {
    const isSelected = desig.code === selectedDesigCode ? 'selected' : '';
    cRole.innerHTML += `<option value="${desig.code}" ${isSelected}>${desig.name} (${desig.level})</option>`;
  });
}

function hrUpdateLocationDropdown(country, selectedLocCode = '') {
  const cLocation = document.getElementById('c-location');
  if (!cLocation) return;
  cLocation.innerHTML = '<option value="">Select City / Office</option>';
  
  if (!country) return;
  
  const filtered = window.hrMasterData.locations.filter(l => l.country === country);
  filtered.forEach(loc => {
    const isSelected = loc.code === selectedLocCode ? 'selected' : '';
    cLocation.innerHTML += `<option value="${loc.code}" ${isSelected}>${loc.name} - ${loc.city}</option>`;
  });
}

// Show/Hide Add Candidate Modals
async function showCreateCandidateModal() {
  await hrLoadDropdownData();
  
  const cDept = document.getElementById('c-dept');
  const cLocation = document.getElementById('c-location');
  const cCountry = document.getElementById('c-country');
  
  // Populate departments
  cDept.innerHTML = '<option value="">None</option>';
  window.hrMasterData.departments.forEach(dept => {
    cDept.innerHTML += `<option value="${dept.ID}">${dept.name}</option>`;
  });
  
  // Initialize designations and location as empty
  cCountry.value = '';
  cLocation.innerHTML = '<option value="">Select City / Office</option>';
  hrUpdateDesignationDropdown('');
  
  // Set up dependency listener
  cDept.onchange = () => {
    hrUpdateDesignationDropdown(cDept.value);
  };
  
  cCountry.onchange = () => {
    hrUpdateLocationDropdown(cCountry.value);
  };
  
  // Reset other inputs
  document.getElementById('c-firstname').value = '';
  document.getElementById('c-lastname').value = '';
  document.getElementById('c-phone-code').value = '+91';
  document.getElementById('c-phone').value = '';
  document.getElementById('c-date').value = '';
  
  document.getElementById('candidate-modal-overlay').classList.add('show');
  lucide.createIcons();
}

function hideCreateCandidateModal() {
  document.getElementById('candidate-modal-overlay').classList.remove('show');
}

// Create Candidate Submission
async function triggerCreateCandidate() {
  const firstName = document.getElementById('c-firstname').value.trim();
  const lastName = document.getElementById('c-lastname').value.trim();
  
  const phoneCode = document.getElementById('c-phone-code').value;
  const phoneNumber = document.getElementById('c-phone').value.trim();
  const phone = phoneNumber ? `${phoneCode} ${phoneNumber}` : '';
  
  const dateOfJoining = document.getElementById('c-date').value;
  const designation_code = document.getElementById('c-role').value;
  const location_code = document.getElementById('c-location').value;
  const department_ID = document.getElementById('c-dept').value;
  
  if (!firstName || !lastName || !dateOfJoining) {
    alert('Please fill out all mandatory fields.');
    return;
  }
  
  hideCreateCandidateModal();
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    const newEmp = await apiCall('/employee-service/Employees', {
      method: 'POST',
      body: {
        firstName,
        lastName,
        phone,
        dateOfJoining,
        status: 'Created', // Start at Created stage of structured onboarding lifecycle
        role: 'Candidate', // Hardcoded candidate role
        designation_code,
        location_code,
        department_ID
      }
    });
    
    // Auto-trigger onboarding milestone timeline
    await apiCall('/onboarding-service/startOnboarding', {
      method: 'POST',
      body: { employeeId: newEmp.ID }
    });
    
    showToast('Candidate created & onboarding milestones initialized!', 'success');
    await loadView();
  } catch (err) {
    showToast(err.message || 'Creation failed.', 'error');
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Complete onboarding activation
async function triggerActivateCandidate(employeeId) {
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    await apiCall('/employee-service/activateCandidate', {
      method: 'POST',
      body: { employeeId }
    });
    showToast('Employee successfully activated as Active Employee!', 'success');
    await loadView();
  } catch (err) {
    showToast(err.message || 'Activation failed.', 'error');
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Deactivate Employee
async function triggerDeactivateCandidate(employeeId) {
  const reason = prompt('Enter reason for deactivation:');
  if (reason === null) return;
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    await apiCall('/employee-service/deactivateEmployee', {
      method: 'POST',
      body: { employeeId, reason: reason || 'Deactivated by HR coordinator' }
    });
    showToast('Employee deactivated.', 'info');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// 3. Document Review Queue View
async function renderHRDocuments(container) {
  try {
    const [docs, allRequests, employees, docTypes] = await Promise.all([
      apiCall('/document-service/Documents?$expand=employee'),
      apiCall('/document-service/DocumentRequests?$expand=employee&$orderby=createdAt desc'),
      apiCall("/employee-service/Employees?$filter=role eq 'Candidate'&$select=ID,firstName,lastName,employeeId,userId"),
      apiCall('/master-data-service/ActiveDocumentTypes()')
    ]);

    // Build options for candidate list
    let empOptions = employees.map(e => {
      const selected = hrSelectedEmployeeId === e.ID ? 'selected' : '';
      return `<option value="${e.ID}" ${selected}>${e.firstName} ${e.lastName} (${e.employeeId || 'N/A'})</option>`;
    }).join('');

    let docTypeOptions = PREDEFINED_DOC_TEMPLATES.map(dt =>
      `<option value="${dt.code}">${dt.name}</option>`
    ).join('');

    // --- Document Requests section ---
    let requestRows = '';
    if (allRequests.length === 0) {
      requestRows = `<tr><td colspan="8" class="notif-empty">No document requests sent yet.</td></tr>`;
    } else {
      allRequests.forEach(req => {
        let badge = 'low';
        if (req.status === 'Fulfilled') badge = 'success';
        else if (req.status === 'Cancelled') badge = 'high';
        else if (req.status === 'Pending') badge = 'medium';
        else if (req.status === 'CorrectionsRequested') badge = 'high';

        const dueDate = req.dueDate ? new Date(req.dueDate).toLocaleDateString() : 'N/A';
        const created = req.createdAt ? new Date(req.createdAt).toLocaleDateString() : 'N/A';

        let actions = '';
        if (req.status === 'Pending' || req.status === 'CorrectionsRequested') {
          actions = `
            <button class="btn-secondary" style="padding:3px 8px;font-size:0.7rem;color:var(--error);border-color:rgba(239,68,68,0.25);" onclick="triggerCancelDocRequest('${req.ID}')">
              <i data-lucide="x-circle" style="width:11px;height:11px;"></i> Cancel
            </button>`;
        } else if (req.status === 'Fulfilled' && req.documentId) {
          actions = `<span style="color:var(--success);font-size:0.75rem;font-weight:600;">✔ Fulfilled</span>`;
        }

        requestRows += `
          <tr>
            <td><strong>${req.employee ? `${req.employee.firstName} ${req.employee.lastName}` : 'N/A'}</strong></td>
            <td><span class="badge badge-low">${req.documentName || req.documentType_code || 'N/A'}</span></td>
            <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${req.description || req.requestReason || ''}">${req.description || req.requestReason || '—'}</td>
            <td>${dueDate}</td>
            <td>${created}</td>
            <td>${req.isMandatory ? '<span class="badge badge-high" style="background:rgba(239,68,68,0.1);color:var(--danger);border:1px solid rgba(239,68,68,0.15);">Mandatory</span>' : '<span class="badge badge-low">Optional</span>'}</td>
            <td><span class="badge badge-${badge}">${req.status === 'CorrectionsRequested' ? 'Corrections Req' : req.status}</span></td>
            <td><div style="display:flex;gap:4px;">${actions}</div></td>
          </tr>`;
      });
    }

    // --- Documents Review Queue section ---
    let rowsHtml = '';
    if (docs.length === 0) {
      rowsHtml = `<tr><td colspan="7" class="notif-empty">No documents uploaded yet.</td></tr>`;
    } else {
      docs.forEach(doc => {
        let statusBadge = 'low';
        if (doc.status === 'Verified') statusBadge = 'success';
        if (doc.status === 'Rejected' || doc.status === 'ApprovalRejected') statusBadge = 'high';
        if (doc.status === 'UnderReview') statusBadge = 'medium';
        if (doc.status === 'ForwardedForApproval') statusBadge = 'medium';
        if (doc.status === 'Approved') statusBadge = 'success';

        let actions = '';
        if (doc.status === 'UnderReview') {
          actions = `
            <button class="btn-primary" style="padding:4px 8px;font-size:0.7rem;background:#10b981; border:none;display:inline-flex;align-items:center;gap:3px;" onclick="triggerVerifyDoc('${doc.ID}', 'Verified')">✔ Verify</button>
            <button class="btn-primary" style="padding:4px 8px;font-size:0.7rem;background:var(--error); border:none;display:inline-flex;align-items:center;gap:3px;" onclick="triggerVerifyDoc('${doc.ID}', 'Rejected')">✘ Reject</button>
            <button class="btn-secondary" style="padding:4px 8px;font-size:0.7rem;display:inline-flex;align-items:center;gap:3px;" onclick="triggerRequestReupload('${doc.ID}')">↩ Reupload</button>`;
        } else if (doc.status === 'Verified') {
          actions = `
            <button class="btn-primary" style="padding:4px 8px;font-size:0.7rem;display:inline-flex;align-items:center;gap:3px;" onclick="triggerForwardForApproval('${doc.ID}', '${(doc.employee?.firstName || '') + ' ' + (doc.employee?.lastName || '')}')">
              <i data-lucide="send" style="width:11px;height:11px;"></i> Forward
            </button>`;
        } else if (doc.status === 'ForwardedForApproval') {
          actions = `<span style="color:var(--warning);font-size:0.75rem;font-weight:600;">⏳ Forwarded to Mgr</span>`;
        } else if (doc.status === 'Approved') {
          actions = `<span style="color:var(--success);font-size:0.75rem;font-weight:600;">✅ Approved</span>`;
        } else if (doc.status === 'ApprovalRejected') {
          actions = `<span style="color:var(--error);font-size:0.75rem;font-weight:600;">❌ Rejected by Mgr</span>`;
        } else {
          actions = `<span style="color:var(--text-muted);font-size:0.75rem;">—</span>`;
        }

        rowsHtml += `
          <tr>
            <td><strong>${doc.employee?.firstName || ''} ${doc.employee?.lastName || 'Candidate'}</strong></td>
            <td><strong>${doc.fileName}</strong></td>
            <td><span class="badge badge-low">${doc.documentType_code || 'General'}</span></td>
            <td><span class="badge badge-${statusBadge}">${doc.status || 'UnderReview'}</span></td>
            <td>${new Date(doc.uploadDate || doc.createdAt).toLocaleDateString()}</td>
            <td>
              <div style="display:flex; gap:6px; align-items:center; white-space:nowrap;">
                <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.7rem; display:inline-flex; align-items:center; gap:3px;" onclick="triggerPreviewDoc('${doc.ID}', '${doc.fileName}')">
                  <i data-lucide="eye" style="width:11px;height:11px;"></i> Preview
                </button>
                <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.7rem; display:inline-flex; align-items:center; gap:3px;" onclick="triggerViewDocDetails('${doc.ID}')">
                  <i data-lucide="info" style="width:11px;height:11px;"></i> Details
                </button>
                <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.7rem; display:inline-flex; align-items:center; gap:3px;" onclick="triggerDownloadDoc('${doc.ID}', '${doc.fileName}')">
                  <i data-lucide="download" style="width:11px;height:11px;"></i> Download
                </button>
                
                ${actions !== '<span style="color:var(--text-muted);font-size:0.75rem;">—</span>' ? '<span style="border-left: 1px solid rgba(255,255,255,0.15); height: 16px; margin: 0 4px;"></span>' : ''}
                
                <div style="display:inline-flex; gap:6px; align-items:center;">${actions}</div>
              </div>
            </td>
          </tr>`;
      });
    }

    container.innerHTML = `
      <!-- Document Requests Panel -->
      <div class="glass-panel" style="margin-bottom: 1.5rem;">
        <div class="panel-header">
          <div>
            <h2 style="margin:0;">Document Requests</h2>
            <p style="color:var(--text-muted);font-size:0.8rem;margin:4px 0 0;">Manage document requests and verify status</p>
          </div>
          <button class="btn-primary" onclick="showRequestDocModal()">
            <i data-lucide="file-plus"></i> Request Document
          </button>
        </div>
        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Doc Name</th>
                <th>Reason / Description</th>
                <th>Due Date</th>
                <th>Requested On</th>
                <th>Requirement</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>${requestRows}</tbody>
          </table>
        </div>
      </div>

      <!-- Document Review Queue -->
      <div class="glass-panel">
        <div class="panel-header">
          <h2>Document Review Queue</h2>
        </div>
        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>File Name</th>
                <th>Category</th>
                <th>Status</th>
                <th>Uploaded</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>

      <!-- Request Document Modal -->
      <div class="modal-overlay" id="request-doc-modal" onclick="if(event.target===this)hideRequestDocModal()">
        <div class="modal" style="max-width:520px;">
          <div class="modal-header">
            <h3><i data-lucide="file-plus" style="width:18px;height:18px;vertical-align:middle;margin-right:6px;"></i>Request Document</h3>
            <button class="icon-btn" onclick="hideRequestDocModal()"><i data-lucide="x"></i></button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label for="req-doc-employee">Candidate *</label>
              <select id="req-doc-employee" class="form-control">
                <option value="">— Select Candidate —</option>
                ${empOptions}
              </select>
            </div>
            
            <div class="form-group">
              <label for="req-doc-template">Document Template *</label>
              <select id="req-doc-template" class="form-control" onchange="handleDocTemplateChange()">
                <option value="">— Select Template (Custom or Predefined) —</option>
                ${PREDEFINED_DOC_TEMPLATES.map(dt => `<option value="${dt.code}">${dt.name}</option>`).join('')}
              </select>
            </div>

            <div class="form-group">
              <label for="req-doc-name">Document Display Name *</label>
              <input type="text" id="req-doc-name" class="form-control" placeholder="E.g. Aadhaar Card Front Side" required />
            </div>

            <div class="form-group">
              <label for="req-doc-desc">Description / Guidelines</label>
              <textarea id="req-doc-desc" class="form-control" rows="2" placeholder="E.g. Please upload clear scan copies of both sides..."></textarea>
            </div>

            <div style="display:flex; align-items:center; gap:8px; margin-bottom:16px;">
              <input type="checkbox" id="req-doc-mandatory" checked style="width:16px; height:16px; accent-color:var(--primary);" />
              <label for="req-doc-mandatory" style="margin:0; font-size:0.875rem; font-weight:600; cursor:pointer;">This document is mandatory for onboarding completion</label>
            </div>

            <div class="form-group">
              <label for="req-doc-reason">HR Internal Reason / Remarks</label>
              <input type="text" id="req-doc-reason" class="form-control" placeholder="E.g. Background check verification" />
            </div>

            <div class="form-group">
              <label for="req-doc-due">Due Date (optional)</label>
              <input type="date" id="req-doc-due" class="form-control" />
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-secondary" onclick="hideRequestDocModal()">Cancel</button>
            <button class="btn-primary" onclick="triggerSendDocRequest()">
              <i data-lucide="send" style="width:14px;height:14px;"></i> Send Request
            </button>
          </div>
        </div>
      </div>

      <!-- Forward for Approval Modal -->
      <div class="modal-overlay" id="forward-approval-modal" onclick="if(event.target===this)hideForwardApprovalModal()">
        <div class="modal" style="max-width:480px;">
          <div class="modal-header">
            <h3><i data-lucide="send" style="width:18px;height:18px;vertical-align:middle;margin-right:6px;"></i>Forward Document</h3>
            <button class="icon-btn" onclick="hideForwardApprovalModal()"><i data-lucide="x"></i></button>
          </div>
          <div class="modal-body">
            <div class="glass-panel" style="background:rgba(99,102,241,0.08);border:1px solid rgba(99,102,241,0.2);padding:12px;margin-bottom:12px;">
              <p style="margin:0;font-size:0.85rem;color:var(--text-muted);">The document will be forwarded to the <strong>manager assigned to this candidate</strong> for approval. Both you and the candidate will be notified.</p>
            </div>
            <div class="form-group">
              <label>Candidate</label>
              <input type="text" id="forward-candidate-name" class="form-control" disabled />
            </div>
            <input type="hidden" id="forward-doc-id" />
            <div class="form-group">
              <label for="forward-comments">Comments / Context for Manager</label>
              <textarea id="forward-comments" class="form-control" rows="3" placeholder="Please approve the verified document..."></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-secondary" onclick="hideForwardApprovalModal()">Cancel</button>
            <button class="btn-primary" onclick="triggerForwardForApprovalSubmit()">
              <i data-lucide="send" style="width:14px;height:14px;"></i> Forward Document
            </button>
          </div>
        </div>
      </div>
    `;

    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading document queue</h2><p>${err.message}</p></div>`;
  }
}

// Populate fields based on document template choice
function handleDocTemplateChange() {
  const code = document.getElementById('req-doc-template').value;
  const template = PREDEFINED_DOC_TEMPLATES.find(t => t.code === code);
  
  if (template) {
    document.getElementById('req-doc-name').value = template.name;
    document.getElementById('req-doc-desc').value = template.desc;
    document.getElementById('req-doc-mandatory').checked = template.mandatory;
  } else {
    document.getElementById('req-doc-name').value = '';
    document.getElementById('req-doc-desc').value = '';
    document.getElementById('req-doc-mandatory').checked = true;
  }
}

// Request Document Modal controls
function showRequestDocModal() {
  document.getElementById('request-doc-modal').classList.add('show');
  lucide.createIcons();
}
function hideRequestDocModal() {
  document.getElementById('request-doc-modal').classList.remove('show');
  hrSelectedEmployeeId = null; // Clear candidate context
}

// Send Document Request Submit
async function triggerSendDocRequest() {
  const employeeId = document.getElementById('req-doc-employee').value;
  const documentTypeCode = document.getElementById('req-doc-template').value || 'CUSTOM';
  const documentName = document.getElementById('req-doc-name').value.trim();
  const description = document.getElementById('req-doc-desc').value.trim();
  const isMandatory = document.getElementById('req-doc-mandatory').checked;
  const requestReason = document.getElementById('req-doc-reason').value.trim();
  const dueDate = document.getElementById('req-doc-due').value;

  if (!employeeId || !documentName) {
    showToast('Candidate and Document Name are required.', 'error');
    return;
  }

  hideRequestDocModal();
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';

  try {
    await apiCall('/document-service/requestDocument', {
      method: 'POST',
      body: {
        employeeId,
        documentTypeCode,
        documentName,
        description: description || null,
        isMandatory: !!isMandatory,
        remarks: requestReason || null, // Mapping comments/reason to remarks field
        dueDate: dueDate || null
      }
    });
    showToast('Document request sent successfully!', 'success');
    await loadView();
  } catch (err) {
    showToast(err.message || 'Failed to send document request.', 'error');
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Forward for Approval Modal Controls
function triggerForwardForApproval(docId, candidateName) {
  document.getElementById('forward-doc-id').value = docId;
  document.getElementById('forward-candidate-name').value = candidateName.trim() || 'Candidate';
  document.getElementById('forward-comments').value = '';
  document.getElementById('forward-approval-modal').classList.add('show');
  lucide.createIcons();
}
function hideForwardApprovalModal() {
  document.getElementById('forward-approval-modal').classList.remove('show');
}

// Submit Forward to Manager
async function triggerForwardForApprovalSubmit() {
  const documentId = document.getElementById('forward-doc-id').value;
  const comments = document.getElementById('forward-comments').value;

  if (!documentId) return;

  hideForwardApprovalModal();
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';

  try {
    await apiCall('/document-service/forwardDocumentForApproval', {
      method: 'POST',
      body: { documentId, comments: comments || null }
    });
    showToast('Document successfully forwarded to candidate\'s manager!', 'success');
    await loadView();
  } catch (err) {
    showToast(err.message || 'Failed to forward document.', 'error');
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Verification action (Accept / Reject)
async function triggerVerifyDoc(documentId, status) {
  const isReject = status === 'Rejected';
  const commentPrompt = isReject 
    ? 'Enter the rejection reason/remarks for the candidate (Required):'
    : 'Enter review comments for marking this document as Verified (Optional):';

  const comment = prompt(commentPrompt);
  if (comment === null) return; // Cancelled prompt
  if (isReject && !comment.trim()) {
    showToast('Rejection remarks are mandatory to reject a document.', 'error');
    return;
  }

  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';

  try {
    await apiCall('/document-service/verifyDocument', {
      method: 'POST',
      body: { documentId, status, comments: comment.trim() || `Verified by HR` }
    });
    showToast(`Document successfully marked as ${status}!`, 'success');
    await loadView();
  } catch (err) {
    showToast(err.message || 'Verification update failed.', 'error');
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Request Reupload action
async function triggerRequestReupload(documentId) {
  const reason = prompt('Enter remarks explaining what needs to be fixed for reupload:');
  if (reason === null) return;
  if (!reason.trim()) {
    showToast('Reupload reason remarks are required.', 'error');
    return;
  }

  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';

  try {
    await apiCall('/document-service/verifyDocument', {
      method: 'POST',
      body: { documentId, status: 'ReuploadRequired', comments: reason.trim() }
    });
    showToast('Reupload request sent to candidate.', 'info');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Cancel Document Request Action
async function triggerCancelDocRequest(requestId) {
  const reason = prompt('Enter reason for cancelling this document request (optional):');
  if (reason === null) return;

  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';

  try {
    await apiCall('/document-service/cancelDocumentRequest', {
      method: 'POST',
      body: { requestId, reason: reason || null }
    });
    showToast('Document request cancelled.', 'info');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// 4. Audit Log Explorer View
async function renderHRAudit(container) {
  try {
    const logs = await apiCall('/audit-log-service/AuditLogs?$orderby=changedAt desc&$top=20');

    let rowsHtml = '';
    if (logs.length === 0) {
      rowsHtml = `<tr><td colspan="5" class="notif-empty">No log records captured.</td></tr>`;
    } else {
      logs.forEach(log => {
        let actionBadge = 'low';
        if (log.action === 'CREATE') actionBadge = 'success';
        if (log.action === 'DELETE') actionBadge = 'high';
        if (log.action === 'UPDATE') actionBadge = 'medium';

        rowsHtml += `
          <tr>
            <td><strong>${log.entityName}</strong></td>
            <td><span class="badge badge-${actionBadge}">${log.action}</span></td>
            <td><code style="font-size:0.75rem; max-width:200px; display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${log.newValue || ''}</code></td>
            <td><code>${log.changedBy || 'System'}</code></td>
            <td>${new Date(log.changedAt).toLocaleString()}</td>
          </tr>
        `;
      });
    }

    container.innerHTML = `
      <div class="glass-panel">
        <div class="panel-header">
          <h2>Application Audit Trails (Last 20 changes)</h2>
        </div>
        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Entity Object</th>
                <th>Event Action</th>
                <th>Payload State</th>
                <th>Author</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      </div>
    `;

    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading audit trails</h2><p>${err.message}</p></div>`;
  }
}

// Download doc helper
async function triggerDownloadDoc(documentId, fileName) {
  try {
    const response = await fetch(`/api/download/${documentId}`, {
      headers: {
        'Authorization': `Basic ${state.authToken}`
      }
    });
    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed to download document');
    }
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'download';
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
    showToast('Download completed.', 'success');
  } catch (err) {
    showToast(err.message || 'Download failed.', 'error');
    console.error(err);
  }
}

// Preview doc helper
async function triggerPreviewDoc(documentId, fileName) {
  try {
    const response = await fetch(`/api/download/${documentId}`, {
      headers: {
        'Authorization': `Basic ${state.authToken}`
      }
    });
    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed to retrieve preview');
    }
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    
    const supportedTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
    if (supportedTypes.includes(blob.type)) {
      window.open(url, '_blank');
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'download';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('File format not previewable. Downloading instead.', 'info');
    }
  } catch (err) {
    showToast(err.message || 'Preview failed.', 'error');
    console.error(err);
  }
}

// View doc details helper with metadata & audit trail popup modal
async function triggerViewDocDetails(documentId) {
  try {
    const doc = await apiCall(`/document-service/Documents(${documentId})?$expand=employee`);
    if (!doc) throw new Error('Document metadata not found');
    
    const auditLogs = await apiCall(`/audit-log-service/AuditLogs?$filter=entityName eq 'Document' and entityId eq '${documentId}'&$orderby=changedAt desc`);
    
    let formattedSize = 'Unknown';
    if (doc.fileSize) {
      if (doc.fileSize < 1024) formattedSize = `${doc.fileSize} B`;
      else if (doc.fileSize < 1024 * 1024) formattedSize = `${Math.round(doc.fileSize / 1024)} KB`;
      else formattedSize = `${(doc.fileSize / (1024 * 1024)).toFixed(2)} MB`;
    }

    let auditHtml = '';
    if (!auditLogs || auditLogs.length === 0) {
      auditHtml = `<li style="color:var(--text-muted);font-size:0.8rem;padding:4px 0;list-style:none;">No audit events recorded yet.</li>`;
    } else {
      auditLogs.forEach(log => {
        const logDateStr = new Date(log.changedAt).toLocaleString();
        const actionBadge = log.action === 'Uploaded' || log.action === 'Re-uploaded' ? 'success' : (log.action === 'Approved' ? 'success' : (log.action === 'Rejected' ? 'high' : 'low'));
        const details = log.newValue || '';
        auditHtml += `
          <li style="border-bottom:1px dashed rgba(255,255,255,0.05);padding:10px 0;list-style:none;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
              <span class="badge badge-${actionBadge}" style="font-size:0.75rem;">${log.action}</span>
              <span style="font-size:0.75rem;color:var(--text-muted);">${logDateStr}</span>
            </div>
            <p style="margin:2px 0 0;font-size:0.8rem;color:var(--text-main);">By: <strong>${log.changedBy}</strong></p>
            ${details ? `<p style="margin:2px 0 0;font-size:0.75rem;color:var(--text-muted);font-style:italic;">${details}</p>` : ''}
          </li>
        `;
      });
    }

    const modalOverlay = document.createElement('div');
    modalOverlay.className = 'modal-overlay';
    modalOverlay.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,0.6);backdrop-filter:blur(8px);z-index:9999;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity 0.25s ease;pointer-events:auto;';
    
    const versionLabel = doc.version ? `V${doc.version} ${doc.isLatest ? '(Latest)' : '(Archived)'}` : 'V1';
    
    modalOverlay.innerHTML = `
      <div class="modal" style="max-width:540px;width:90%;transform:scale(0.9);transition:transform 0.25s ease;background:var(--bg-card);border:var(--glass-border);border-radius:var(--radius-lg);padding:24px;box-shadow:var(--shadow-lg);">
        <div class="modal-header" style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:12px;margin-bottom:16px;">
          <h3 style="margin:0;font-size:1.2rem;font-weight:700;color:var(--text-main);display:flex;align-items:center;"><i data-lucide="info" style="width:18px;height:18px;margin-right:6px;color:var(--primary);"></i>Document Metadata Details</h3>
          <button class="icon-btn" id="close-details-btn" style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:1.25rem;"><i data-lucide="x"></i></button>
        </div>
        <div class="modal-body" style="max-height:400px;overflow-y:auto;padding-right:4px;text-align:left;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px;">
            <div>
              <span style="font-size:0.75rem;color:var(--text-muted);display:block;">Employee ID</span>
              <strong style="font-size:0.85rem;color:var(--text-main);">${doc.employee?.employeeId || doc.employee_ID || 'N/A'}</strong>
            </div>
            <div>
              <span style="font-size:0.75rem;color:var(--text-muted);display:block;">Candidate Name</span>
              <strong style="font-size:0.85rem;color:var(--text-main);">${doc.employee?.firstName || ''} ${doc.employee?.lastName || 'N/A'}</strong>
            </div>
            <div>
              <span style="font-size:0.75rem;color:var(--text-muted);display:block;">Document Type</span>
              <strong style="font-size:0.85rem;color:var(--text-main);">${doc.documentType_code || 'Other'}</strong>
            </div>
            <div>
              <span style="font-size:0.75rem;color:var(--text-muted);display:block;">Version Status</span>
              <strong style="font-size:0.85rem;color:var(--text-main);">${versionLabel}</strong>
            </div>
            <div>
              <span style="font-size:0.75rem;color:var(--text-muted);display:block;">Original File Name</span>
              <strong style="font-size:0.85rem;color:var(--text-main);word-break:break-all;">${doc.fileName}</strong>
            </div>
            <div>
              <span style="font-size:0.75rem;color:var(--text-muted);display:block;">Stored Reference</span>
              <strong style="font-size:0.85rem;color:var(--text-main);word-break:break-all;">${doc.storagePath || 'N/A'}</strong>
            </div>
            <div>
              <span style="font-size:0.75rem;color:var(--text-muted);display:block;">File Size / MIME Type</span>
              <strong style="font-size:0.85rem;color:var(--text-main);">${formattedSize} &nbsp;·&nbsp; ${doc.mimeType || 'N/A'}</strong>
            </div>
            <div>
              <span style="font-size:0.75rem;color:var(--text-muted);display:block;">Uploaded Timestamp</span>
              <strong style="font-size:0.85rem;color:var(--text-main);">${new Date(doc.uploadDate || doc.createdAt).toLocaleString()}</strong>
            </div>
            <div>
              <span style="font-size:0.75rem;color:var(--text-muted);display:block;">Current Status</span>
              <strong style="font-size:0.85rem;color:var(--text-main);">${doc.status || 'UnderReview'}</strong>
            </div>
            <div>
              <span style="font-size:0.75rem;color:var(--text-muted);display:block;">Verified / Audited By</span>
              <strong style="font-size:0.85rem;color:var(--text-main);">${doc.verifiedBy || 'Pending Review'}</strong>
            </div>
          </div>
          
          ${doc.verificationComments ? `
            <div style="background:rgba(255,255,255,0.02);border:1px dashed rgba(255,255,255,0.08);border-radius:6px;padding:12px;margin-bottom:20px;">
              <span style="font-size:0.75rem;color:var(--text-muted);display:block;margin-bottom:4px;">HR Review Remarks</span>
              <p style="margin:0;font-size:0.85rem;color:var(--text-main);line-height:1.4;">${doc.verificationComments}</p>
            </div>
          ` : ''}

          <div style="border-top:1px solid rgba(255,255,255,0.1);padding-top:16px;">
            <h4 style="margin:0 0 10px 0;font-size:0.95rem;font-weight:600;color:var(--text-main);display:flex;align-items:center;"><i data-lucide="history" style="width:14px;height:14px;margin-right:4px;"></i>Document Audit Trail</h4>
            <ul style="padding:0;margin:0;">
              ${auditHtml}
            </ul>
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;margin-top:20px;border-top:1px solid rgba(255,255,255,0.1);padding-top:12px;">
          <button class="btn-primary" id="close-details-btn-bottom" style="padding:6px 16px;font-size:0.85rem;">Close</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(modalOverlay);
    lucide.createIcons();
    
    setTimeout(() => {
      modalOverlay.style.opacity = '1';
      modalOverlay.querySelector('.modal').style.transform = 'scale(1)';
    }, 10);

    const closeModal = () => {
      modalOverlay.style.opacity = '0';
      modalOverlay.querySelector('.modal').style.transform = 'scale(0.9)';
      setTimeout(() => {
        if (modalOverlay.parentNode) document.body.removeChild(modalOverlay);
      }, 250);
    };

    modalOverlay.querySelector('#close-details-btn').addEventListener('click', closeModal);
    modalOverlay.querySelector('#close-details-btn-bottom').addEventListener('click', closeModal);
    modalOverlay.addEventListener('click', e => {
      if (e.target === modalOverlay) closeModal();
    });
  } catch (err) {
    showToast(err.message || 'Failed to display document details.', 'error');
    console.error(err);
  }
}

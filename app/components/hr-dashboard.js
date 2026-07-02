/* ==========================================================================
   HR Dashboard Components
   ========================================================================== */

// 1. HR Dashboard View
async function renderHRDashboard(container) {
  try {
    const stats = await apiCall('/dashboard-service/HRDashboard()');
    
    // Fetch active processes list
    const processes = await apiCall('/onboarding-service/OnboardingProcesses?$expand=employee');
    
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

    container.innerHTML = `
      <div class="grid-3">
        <!-- Stat Card 1 -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(99, 102, 241, 0.15)">
            <i data-lucide="users"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.totalCandidates}</span>
            <span class="stat-label">Total Candidates</span>
          </div>
        </div>

        <!-- Stat Card 2 -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(245, 158, 11, 0.15); color: var(--warning);">
            <i data-lucide="refresh-cw"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.onboardingInProgress}</span>
            <span class="stat-label">In Onboarding</span>
          </div>
        </div>

        <!-- Stat Card 3 -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(16, 185, 129, 0.15); color: var(--success);">
            <i data-lucide="award"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.onboardingCompleted}</span>
            <span class="stat-label">Completed Pipelines</span>
          </div>
        </div>
      </div>

      <div class="grid-3">
        <!-- Stat Card 4 -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(239, 68, 68, 0.15); color: var(--error);">
            <i data-lucide="file-check"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.documentsPendingVerification}</span>
            <span class="stat-label">Documents Awaiting Review</span>
          </div>
        </div>

        <!-- Stat Card 5 -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(6, 182, 212, 0.15); color: var(--info);">
            <i data-lucide="calendar"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.joiningThisMonth}</span>
            <span class="stat-label">Joining This Month</span>
          </div>
        </div>

        <!-- Stat Card 6 -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(236, 72, 153, 0.15); color: var(--secondary);">
            <i data-lucide="message-square"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.pendingManagerApprovals}</span>
            <span class="stat-label">Manager Approvals Pending</span>
          </div>
        </div>
      </div>

      <!-- Onboarding Pipelines Table -->
      <div class="glass-panel">
        <div class="panel-header">
          <h2>Active Pipelines</h2>
        </div>
        <div class="premium-table-wrapper">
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
    `;
    
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error</h2><p>${err.message}</p></div>`;
  }
}

// Approve HR Stage Action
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
    const employees = await apiCall('/employee-service/Employees?$expand=department,designation,location');
    
    let candidateRows = '';
    employees.forEach(emp => {
      let statusBadge = 'low';
      if (emp.status === 'Active') statusBadge = 'success';
      if (emp.status === 'Onboarding') statusBadge = 'medium';
      if (emp.status === 'Deactivated') statusBadge = 'high';
      
      let actionButtons = '';
      if (emp.status === 'Onboarding') {
        actionButtons = `
          <button class="btn-primary" style="padding: 4px 8px; font-size: 0.7rem;" onclick="triggerActivateCandidate('${emp.ID}')">
            Activate
          </button>
        `;
      }
      
      actionButtons += `
        <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.7rem; color:var(--error); border-color:rgba(239,68,68,0.2);" onclick="triggerDeactivateCandidate('${emp.ID}')">
          Deactivate
        </button>
      `;

      candidateRows += `
        <tr>
          <td><strong>${emp.firstName} ${emp.lastName}</strong></td>
          <td><code>${emp.employeeId || 'N/A'}</code></td>
          <td>${emp.email}</td>
          <td>${emp.designation?.name || emp.role || 'N/A'}</td>
          <td>${emp.location?.name || 'N/A'}</td>
          <td><span class="badge badge-${statusBadge}">${emp.status}</span></td>
          <td><div style="display:flex; gap:6px;">${actionButtons}</div></td>
        </tr>
      `;
    });

    container.innerHTML = `
      <div class="glass-panel">
        <div class="panel-header">
          <h2>Candidates & Employees Directory</h2>
          <button class="btn-primary" onclick="showCreateCandidateModal()">
            <i data-lucide="user-plus"></i> Add New Candidate
          </button>
        </div>
        
        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Full Name</th>
                <th>Employee ID</th>
                <th>Email Address</th>
                <th>Role / Designation</th>
                <th>Location</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${candidateRows}
            </tbody>
          </table>
        </div>
      </div>
      
      <!-- Add Candidate Modal Overlay -->
      <div class="modal-overlay" id="candidate-modal-overlay" onclick="if(event.target === this) hideCreateCandidateModal()">
        <div class="modal">
          <div class="modal-header">
            <h3>Add New Candidate</h3>
            <button class="icon-btn" onclick="hideCreateCandidateModal()"><i data-lucide="x"></i></button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label for="c-firstname">First Name</label>
              <input type="text" id="c-firstname" class="form-control" placeholder="Alice" required />
            </div>
            <div class="form-group">
              <label for="c-lastname">Last Name</label>
              <input type="text" id="c-lastname" class="form-control" placeholder="Smith" required />
            </div>
            <div class="form-group">
              <label for="c-email">Email Address</label>
              <input type="email" id="c-email" class="form-control" placeholder="alice@portal.local" required />
            </div>
            <div class="form-group">
              <label for="c-phone">Phone Number</label>
              <input type="text" id="c-phone" class="form-control" placeholder="9999999999" />
            </div>
            <div class="form-group">
              <label for="c-date">Joining Date</label>
              <input type="date" id="c-date" class="form-control" required />
            </div>
            <div class="form-group">
              <label for="c-role">Designation Code</label>
              <select id="c-role" class="form-control">
                <option value="DEV">Associate Developer</option>
                <option value="SDEV">Senior Developer</option>
                <option value="MGR">Project Manager</option>
              </select>
            </div>
            <div class="form-group">
              <label for="c-location">Location Code</label>
              <select id="c-location" class="form-control">
                <option value="HYD">Hyderabad Office</option>
                <option value="BLR">Bengaluru Office</option>
                <option value="REMOTE">Work From Home</option>
              </select>
            </div>
            <div class="form-group">
              <label for="c-dept">Department</label>
              <select id="c-dept" class="form-control">
                <option value="d0000000-0000-0000-0000-000000000003">Engineering</option>
                <option value="d0000000-0000-0000-0000-000000000001">Human Resources</option>
                <option value="d0000000-0000-0000-0000-000000000002">Information Technology</option>
              </select>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-secondary" onclick="hideCreateCandidateModal()">Cancel</button>
            <button class="btn-primary" onclick="triggerCreateCandidate()">Create Candidate</button>
          </div>
        </div>
      </div>
    `;
    
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading employees</h2><p>${err.message}</p></div>`;
  }
}

// Modal Toggle Handlers
function showCreateCandidateModal() {
  const modal = document.getElementById('candidate-modal-overlay');
  modal.classList.add('show');
  lucide.createIcons();
}
function hideCreateCandidateModal() {
  const modal = document.getElementById('candidate-modal-overlay');
  modal.classList.remove('show');
}

// Create Candidate Submission
async function triggerCreateCandidate() {
  const firstName = document.getElementById('c-firstname').value;
  const lastName = document.getElementById('c-lastname').value;
  const email = document.getElementById('c-email').value;
  const phone = document.getElementById('c-phone').value;
  const dateOfJoining = document.getElementById('c-date').value;
  const designation_code = document.getElementById('c-role').value;
  const location_code = document.getElementById('c-location').value;
  const department_ID = document.getElementById('c-dept').value;
  
  if (!firstName || !lastName || !email || !dateOfJoining) {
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
        email,
        phone,
        dateOfJoining,
        status: 'Onboarding',
        role: designation_code,
        designation_code,
        location_code,
        department_ID,
        userId: email.split('@')[0]
      }
    });
    
    // Auto-trigger onboarding workflow after creation
    await apiCall('/onboarding-service/startOnboarding', {
      method: 'POST',
      body: { employeeId: newEmp.ID }
    });
    
    showToast('Candidate added & onboarding workflow initialized!', 'success');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Convert Candidate to Active Employee
async function triggerActivateCandidate(employeeId) {
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    await apiCall('/employee-service/activateCandidate', {
      method: 'POST',
      body: { employeeId }
    });
    showToast('Employee successfully activated!', 'success');
    await loadView();
  } catch (err) {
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
    const docs = await apiCall('/document-service/Documents?$expand=employee');
    
    let rowsHtml = '';
    docs.forEach(doc => {
      let statusBadge = 'low';
      if (doc.status === 'Verified') statusBadge = 'success';
      if (doc.status === 'Rejected') statusBadge = 'high';
      if (doc.status === 'UnderReview') statusBadge = 'medium';
      
      let actions = '';
      if (doc.status === 'UnderReview') {
        actions = `
          <button class="btn-primary" style="padding: 4px 8px; font-size: 0.7rem; background:var(--success);" onclick="triggerVerifyDoc('${doc.ID}', 'Verified')">
            Verify
          </button>
          <button class="btn-primary" style="padding: 4px 8px; font-size: 0.7rem; background:var(--error);" onclick="triggerVerifyDoc('${doc.ID}', 'Rejected')">
            Reject
          </button>
        `;
      } else {
        actions = `<span style="color:var(--text-muted); font-size:0.75rem;">Verified At: ${doc.verifiedAt ? new Date(doc.verifiedAt).toLocaleDateString() : 'N/A'}</span>`;
      }

      rowsHtml += `
        <tr>
          <td><strong>${doc.employee?.firstName || ''} ${doc.employee?.lastName || 'Candidate'}</strong></td>
          <td><strong>${doc.fileName}</strong></td>
          <td><span class="badge badge-low">${doc.documentType_code || 'Credential'}</span></td>
          <td><span class="badge badge-${statusBadge}">${doc.status || 'UnderReview'}</span></td>
          <td>${new Date(doc.uploadDate || doc.createdAt).toLocaleDateString()}</td>
          <td><div style="display:flex; gap:6px;">${actions}</div></td>
        </tr>
      `;
    });

    container.innerHTML = `
      <div class="glass-panel">
        <div class="panel-header">
          <h2>Candidate Document Verification Queue</h2>
        </div>
        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>File Name</th>
                <th>Category</th>
                <th>Verification Status</th>
                <th>Uploaded At</th>
                <th>Actions</th>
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
    container.innerHTML = `<div class="glass-panel"><h2>Error loading document queue</h2><p>${err.message}</p></div>`;
  }
}

// Verification action
async function triggerVerifyDoc(documentId, status) {
  const comment = prompt(`Enter review comments for marking this document as ${status}:`);
  if (comment === null) return;
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    await apiCall('/document-service/verifyDocument', {
      method: 'POST',
      body: { documentId, status, comments: comment || `Approved by HR` }
    });
    showToast(`Document marked as ${status}!`, 'success');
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

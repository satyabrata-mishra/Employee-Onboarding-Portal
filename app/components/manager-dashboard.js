/* ==========================================================================
   Manager Dashboard Components
   ========================================================================== */

// 1. Manager Dashboard View
async function renderManagerDashboard(container) {
  container.innerHTML = renderDashboardSkeleton();
  
  try {
    const [stats, notifications] = await Promise.all([
      apiCall('/dashboard-service/ManagerDashboard()'),
      apiCall('/notification-service/MyNotifications()')
    ]);
    
    const greeting = getGreeting();
    const mgrName = state.userProfile?.name || 'Line Manager';
    
    container.innerHTML = `
      <!-- Greeting Banner -->
      <div class="greeting-banner">
        <div>
          <h1>${greeting}, ${mgrName}!</h1>
          <p>Manager Work Center. Manage your team allocations, approve workflow requests, and guide onboarding candidates.</p>
        </div>
        <div style="font-size: 2.5rem;">👔</div>
      </div>

      <!-- Quick Actions Grid Section -->
      <div class="glass-panel" style="margin-bottom: 24px;">
        <div class="panel-header" style="margin-bottom: 16px;">
          <h2><i data-lucide="zap" style="display:inline; margin-right:8px; width: 18px; height: 18px; color: var(--primary);"></i> Manager Shortcuts</h2>
        </div>
        <div class="quick-actions-grid">
          <div class="quick-action-btn" onclick="state.currentPage='assets'; loadView();">
            <i data-lucide="laptop"></i>
            <span>Request Assets</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='team'; loadView();">
            <i data-lucide="users"></i>
            <span>View Team</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='assets'; loadView();">
            <i data-lucide="clipboard-list"></i>
            <span>View Asset Requests</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='approvals'; loadView();">
            <i data-lucide="check-square"></i>
            <span>Track Approvals</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='ai-assistant'; loadView();">
            <i data-lucide="bot"></i>
            <span>AI Recruiter</span>
          </div>
        </div>
      </div>

      <!-- Statistics Grid -->
      <div class="grid-4" style="margin-bottom: 24px;">
        <!-- Team Size Card -->
        <div class="glass-panel stat-card" onclick="state.currentPage='team'; loadView();" style="cursor:pointer;">
          <div class="stat-icon" style="background-color: rgba(99, 102, 241, 0.15)">
            <i data-lucide="users"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.teamSize}</span>
            <span class="stat-label">Direct Reports</span>
          </div>
        </div>

        <!-- Pending Approvals Card -->
        <div class="glass-panel stat-card" style="cursor:pointer;" onclick="state.currentPage='approvals'; loadView();">
          <div class="stat-icon" style="background-color: rgba(239, 68, 68, 0.15); color: var(--error);">
            <i data-lucide="check-square"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.pendingApprovals}</span>
            <span class="stat-label">Pending Forms</span>
          </div>
        </div>

        <!-- Onboarding in Team -->
        <div class="glass-panel stat-card" onclick="state.currentPage='team'; loadView();" style="cursor:pointer;">
          <div class="stat-icon" style="background-color: rgba(245, 158, 11, 0.15); color: var(--warning);">
            <i data-lucide="compass"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.onboardingInTeam}</span>
            <span class="stat-label">In Onboarding</span>
          </div>
        </div>

        <!-- Approvals this month -->
        <div class="glass-panel stat-card" onclick="state.currentPage='approvals'; loadView();" style="cursor:pointer;">
          <div class="stat-icon" style="background-color: rgba(16, 185, 129, 0.15); color: var(--success);">
            <i data-lucide="file-check"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.approvedThisMonth}</span>
            <span class="stat-label">Approved Month</span>
          </div>
        </div>
      </div>

      <!-- Dashboard Layout Grid -->
      <div class="dashboard-grid-layout">
        
        <!-- Left: Manager Overview -->
        <div class="glass-panel" style="padding: 24px;">
          <div class="panel-header" style="border-bottom: var(--glass-border); padding-bottom: 12px; margin-bottom: 16px;">
            <h2>Team Resource Overview</h2>
          </div>
          <p style="color:var(--text-muted); font-size:0.875rem; margin-bottom: 20px; line-height: 1.5;">
            Use this panel to oversee tasks assigned to your direct reports, request hardware configurations for team members, or leverage the diagnostic capabilities of the AI Recruiter to check profile details and skills match.
          </p>
          <div style="display:flex; gap:12px;">
            <button class="btn-primary" onclick="state.currentPage='approvals'; loadView();">
              <i data-lucide="clipboard-list"></i> Manage Pending approvals
            </button>
            <button class="btn-primary" style="background:var(--bg-hover); color:var(--text-main); border:var(--glass-border);" onclick="state.currentPage='team'; loadView();">
              <i data-lucide="users"></i> View Team Status
            </button>
          </div>
        </div>

        <!-- Right: Alerts, Timeline, Announcements -->
        <div style="display:flex; flex-direction:column; gap:24px;">
          ${renderActivityTimeline(notifications)}
          ${renderNotificationsPanel(notifications)}
          ${renderAnnouncementSection('manager')}
        </div>

      </div>
    `;
    
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error</h2><p>${err.message}</p></div>`;
  }
}

// 2. Pending Approvals Grid View
async function renderManagerApprovals(container) {
  try {
    const approvals = await apiCall('/approval-service/MyPendingApprovals()');
    
    let rowsHtml = '';
    if (approvals.length === 0) {
      rowsHtml = `<tr><td colspan="6" class="notif-empty">🎉 No pending approval requests.</td></tr>`;
    } else {
      approvals.forEach(appr => {
        rowsHtml += `
          <tr>
            <td><strong>${appr.approvalType} Approval</strong></td>
            <td>${appr.comments}</td>
            <td><span class="badge badge-medium">${appr.status}</span></td>
            <td>${new Date(appr.requestDate || appr.createdAt).toLocaleDateString()}</td>
            <td>
              <div style="display:flex; gap:6px;">
                <button class="btn-primary" style="padding: 4px 8px; font-size: 0.72rem; background:var(--success);" onclick="triggerApprove('${appr.ID}', 'Approved')">
                  Approve
                </button>
                <button class="btn-primary" style="padding: 4px 8px; font-size: 0.72rem; background:var(--error);" onclick="triggerApprove('${appr.ID}', 'Rejected')">
                  Reject
                </button>
                <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.72rem;" onclick="triggerDelegate('${appr.ID}')">
                  Delegate
                </button>
              </div>
            </td>
          </tr>
        `;
      });
    }

    container.innerHTML = `
      <div class="glass-panel">
        <div class="panel-header">
          <h2>Pending Approval Queue</h2>
        </div>
        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Approval Type</th>
                <th>Request Details</th>
                <th>Status</th>
                <th>Requested At</th>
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
    container.innerHTML = `<div class="glass-panel"><h2>Error loading approvals</h2><p>${err.message}</p></div>`;
  }
}

// Approve / Reject Action Handler
async function triggerApprove(approvalId, decision) {
  const comment = prompt(`Enter comments for ${decision} decision:`);
  if (comment === null) return;
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  const endpoint = decision === 'Approved' ? '/approval-service/approveRequest' : '/approval-service/rejectRequest';
  
  try {
    await apiCall(endpoint, {
      method: 'POST',
      body: { approvalId, comments: comment || 'Proceeding.' }
    });
    showToast(`Approval successfully ${decision.toLowerCase()}!`, 'success');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Delegate Action Handler
async function triggerDelegate(approvalId) {
  // Mock delegation - prompts for IT ID or HR ID
  const newApproverId = prompt('Enter new Approver ID (UUID):\nE.g. HR Coordinator: e0000000-0000-0000-0000-000000000001');
  if (!newApproverId) return;
  const reason = prompt('Enter delegation reason:');
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    await apiCall('/approval-service/delegateApproval', {
      method: 'POST',
      body: { approvalId, newApproverId, reason: reason || 'Delegating approval authority' }
    });
    showToast('Approval request successfully delegated!', 'success');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// 3. Team Roster View
async function renderManagerTeam(container) {
  try {
    const team = await apiCall('/employee-service/ManagerTeam()');
    
    let rowsHtml = '';
    if (team.length === 0) {
      rowsHtml = `<tr><td colspan="5" class="notif-empty">No team members assigned.</td></tr>`;
    } else {
      team.forEach(member => {
        let statusBadge = 'low';
        if (member.status === 'Active') statusBadge = 'success';
        if (member.status === 'Onboarding') statusBadge = 'medium';

        rowsHtml += `
          <tr>
            <td><strong>${member.firstName} ${member.lastName}</strong></td>
            <td><code>${member.employeeId || 'N/A'}</code></td>
            <td>${member.email}</td>
            <td><span class="badge badge-${statusBadge}">${member.status}</span></td>
            <td>
              <button class="btn-primary" style="padding: 4px 8px; font-size: 0.72rem;" onclick="triggerAIOonboardingSummary('${member.ID}', '${member.firstName}')">
                <i data-lucide="bot" style="width:12px; height:12px; display:inline;"></i> Summarize Status
              </button>
            </td>
          </tr>
        `;
      });
    }

    container.innerHTML = `
      <div class="glass-panel">
        <div class="panel-header">
          <h2>My Direct Team</h2>
        </div>
        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Employee ID</th>
                <th>Email</th>
                <th>Status</th>
                <th>AI Actions</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      </div>
      
      <!-- AI Summary Modal -->
      <div class="modal-overlay" id="ai-summary-modal-overlay">
        <div class="modal" style="max-width: 600px;">
          <div class="modal-header">
            <h3 id="ai-modal-title">AI Summary</h3>
            <button class="icon-btn" onclick="hideAISummaryModal()"><i data-lucide="x"></i></button>
          </div>
          <div class="modal-body" id="ai-modal-body" style="font-size:0.875rem; line-height:1.5; color:var(--text-main); background:var(--bg-input); padding: 20px; border-radius: var(--radius-md); max-height: 400px; overflow-y:auto;">
            <!-- AI text will load here -->
          </div>
          <div class="modal-footer">
            <button class="btn-primary" onclick="hideAISummaryModal()">Got it</button>
          </div>
        </div>
      </div>
    `;
    
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading team</h2><p>${err.message}</p></div>`;
  }
}

// AI Onboarding Summary Trigger
async function triggerAIOonboardingSummary(employeeId, name) {
  const modal = document.getElementById('ai-summary-modal-overlay');
  const title = document.getElementById('ai-modal-title');
  const body = document.getElementById('ai-modal-body');
  
  modal.classList.add('show');
  title.innerHTML = `<i data-lucide="bot" style="display:inline; margin-right:8px; stroke:var(--primary);"></i> AI Summary: Onboarding Report for ${name}`;
  body.innerHTML = '<div style="display:flex; justify-content:center; align-items:center; gap:8px;"><div class="spinner" style="width:24px; height:24px;"></div> Generating summary...</div>';
  lucide.createIcons();
  
  try {
    const result = await apiCall('/ai-service/generateOnboardingSummary', {
      method: 'POST',
      body: { employeeId }
    });
    
    body.innerHTML = `<p>${result.summary || 'Summary not found.'}</p>`;
  } catch (err) {
    body.textContent = 'Error generating summary: ' + err.message;
  }
}

function hideAISummaryModal() {
  const modal = document.getElementById('ai-summary-modal-overlay');
  modal.classList.remove('show');
}

/* ==========================================================================
   Manager Asset Requests Management
   ========================================================================== */

// 5. Manager Assets View
async function renderManagerAssets(container) {
  const loader = document.getElementById('loading-overlay');
  if (loader) {
    loader.style.opacity = '1';
    loader.style.pointerEvents = 'auto';
  }

  try {
    // 1. Fetch manager profile to get their ID
    const managerProfile = await apiCall('/employee-service/MyProfile()');
    const managerId = managerProfile.ID;

    // 2. Fetch direct reports and asset requests
    const [team, requests, assetTypes] = await Promise.all([
      apiCall(`/employee-service/Employees?$filter=manager_ID eq ${managerId}`),
      apiCall(`/asset-service/AssetRequests?$expand=employee,items($expand=assetType)&$orderby=requestDate desc`),
      apiCall('/asset-service/AssetTypes?$filter=active eq true&$orderby=sortOrder asc')
    ]);

    // Calculate stats
    const teamSize = team.length;
    const pendingCount = requests.filter(r => r.status === 'Submitted' || r.status === 'Pending IT Review' || r.status === 'Partially Allocated').length;
    const completedCount = requests.filter(r => r.status === 'Active' || r.status === 'Fully Allocated').length;

    let rowsHtml = '';
    if (requests.length === 0) {
      rowsHtml = `<tr><td colspan="6" class="notif-empty">No asset requests submitted yet.</td></tr>`;
    } else {
      requests.forEach(req => {
        let badge = 'low';
        if (req.status === 'Active' || req.status === 'Fully Allocated') badge = 'success';
        else if (req.status === 'Rejected' || req.status === 'Cancelled') badge = 'high';
        else if (req.status === 'Submitted' || req.status === 'Pending IT Review' || req.status === 'Partially Allocated') badge = 'medium';

        const reqDate = req.requestDate ? new Date(req.requestDate).toLocaleDateString() : 'N/A';
        const reqItems = req.items || [];
        const itemsListStr = reqItems.map(i => `${i.assetType?.name || i.assetType_code} (Qty: ${i.quantity}) [${i.status}]`).join(', ');

        rowsHtml += `
          <tr style="cursor:pointer;" onclick="toggleManagerRequestDetail('${req.ID}')">
            <td><strong>${req.employee?.firstName || ''} ${req.employee?.lastName || 'Candidate'}</strong></td>
            <td style="max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${itemsListStr}">${itemsListStr || 'None'}</td>
            <td>${reqDate}</td>
            <td><span class="badge badge-${badge}">${req.status}</span></td>
            <td><em style="font-size:0.8rem;color:var(--text-muted);">${req.justification || 'No justification provided.'}</em></td>
            <td>
              <button class="btn-secondary" style="padding:3px 8px;font-size:0.7rem;" onclick="event.stopPropagation(); toggleManagerRequestDetail('${req.ID}')">
                <i data-lucide="eye" style="width:11px;height:11px;display:inline;"></i> View Details
              </button>
            </td>
          </tr>
          <tr id="details-row-${req.ID}" style="display:none; background:rgba(255,255,255,0.02);">
            <td colspan="6" style="padding: 16px; border-left: 3px solid var(--primary);">
              <div style="display:flex; flex-direction:column; gap:10px;">
                <h4 style="margin:0;font-size:0.85rem;color:var(--text-main);">Detailed Asset Breakdown:</h4>
                <div class="premium-table-wrapper" style="margin-top:8px; border:none;">
                  <table class="premium-nested-table" style="margin:0;">
                    <thead>
                      <tr>
                        <th>Asset Category</th>
                        <th>Requested Qty</th>
                        <th>Status</th>
                        <th>IT Remarks / Comments</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${reqItems.map(i => `
                        <tr>
                          <td><strong>${i.assetType?.name || i.assetType_code}</strong></td>
                          <td>${i.quantity}</td>
                          <td><span class="badge badge-${i.status === 'Approved' || i.status === 'Confirmed' ? 'success' : (i.status === 'Rejected' ? 'high' : 'medium')}">${i.status}</span></td>
                          <td>${i.remarks || '—'}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
                ${req.itRemarks ? `<div style="font-size:0.8rem; margin-top:8px;"><strong>IT Team Response:</strong> <span style="color:var(--warning);">${req.itRemarks}</span></div>` : ''}
              </div>
            </td>
          </tr>
        `;
      });
    }

    // Dropdown options for selecting employee
    let employeeOptions = '';
    team.forEach(emp => {
      employeeOptions += `<option value="${emp.ID}">${emp.firstName} ${emp.lastName} (${emp.employeeId || 'N/A'})</option>`;
    });

    // Dropdown options for asset categories
    let categoryOptions = '';
    assetTypes.forEach(t => {
      categoryOptions += `<option value="${t.code}">${t.name}</option>`;
    });

    container.innerHTML = `
      <div class="grid-3">
        <!-- Direct Reports -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(99, 102, 241, 0.15)">
            <i data-lucide="users"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${teamSize}</span>
            <span class="stat-label">Direct Reports</span>
          </div>
        </div>

        <!-- Pending Requests -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(245, 158, 11, 0.15); color: var(--warning);">
            <i data-lucide="compass"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${pendingCount}</span>
            <span class="stat-label">Pending IT Requests</span>
          </div>
        </div>

        <!-- Active Allocations -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(16, 185, 129, 0.15); color: var(--success);">
            <i data-lucide="check-square"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${completedCount}</span>
            <span class="stat-label">Completed Requests</span>
          </div>
        </div>
      </div>

      <!-- Action panel -->
      <div class="glass-panel">
        <div class="panel-header" style="display:flex; justify-content:space-between; align-items:center;">
          <h2>Submitted Asset Requests</h2>
          <button class="btn-primary" onclick="showCreateAssetRequestModal()">
            <i data-lucide="plus"></i> Request New Assets
          </button>
        </div>

        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Team Member</th>
                <th>Requested Assets</th>
                <th>Request Date</th>
                <th>Status</th>
                <th>Justification</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Asset Request Wizard Modal -->
      <div class="modal-overlay" id="req-asset-modal-overlay">
        <div class="modal" style="max-width:540px;">
          <div class="modal-header">
            <h3><i data-lucide="laptop" style="display:inline; vertical-align:middle; margin-right:6px;"></i>Request Team Hardware / Access</h3>
            <button class="icon-btn" onclick="hideCreateAssetRequestModal()"><i data-lucide="x"></i></button>
          </div>
          <div class="modal-body" style="display:flex; flex-direction:column; gap:16px;">
            <div class="form-group">
              <label for="req-asset-employee">Select Reporting Team Member *</label>
              <select id="req-asset-employee" class="form-control" required>
                <option value="">— Select Employee —</option>
                ${employeeOptions}
              </select>
            </div>

            <div class="form-group">
              <label>Requested Asset Items *</label>
              <div id="req-asset-items-container" style="display:flex; flex-direction:column; gap:8px;">
                <!-- Dynamically added rows -->
                <div class="req-item-row" style="display:flex; gap:8px; align-items:center;">
                  <select class="form-control req-item-type" style="flex:2;" required>
                    <option value="">— Select Category —</option>
                    ${categoryOptions}
                  </select>
                  <input type="number" class="form-control req-item-qty" placeholder="Qty" value="1" min="1" max="5" style="flex:0.6; text-align:center;" required />
                  <button class="icon-btn" style="color:var(--error); border-color:rgba(239,68,68,0.2);" onclick="removeRequestItemRow(this)">
                    <i data-lucide="trash-2" style="width:14px;height:14px;"></i>
                  </button>
                </div>
              </div>
              <button class="text-btn" style="margin-top:8px; display:inline-flex; align-items:center; gap:4px; font-weight:600;" onclick="addRequestItemRow()">
                <i data-lucide="plus-circle" style="width:14px;height:14px;"></i> Add Category
              </button>
            </div>

            <div class="form-group">
              <label for="req-asset-justification">Business Justification *</label>
              <textarea id="req-asset-justification" class="form-control" placeholder="Provide business justification (e.g. Needs software dev laptop and accessories)..." rows="3" required></textarea>
            </div>

            <div class="form-group">
              <label for="req-asset-date">Required Date (Optional)</label>
              <input type="date" id="req-asset-date" class="form-control" />
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-secondary" onclick="hideCreateAssetRequestModal()">Cancel</button>
            <button class="btn-primary" onclick="triggerSubmitAssetRequest()">Submit Request</button>
          </div>
        </div>
      </div>
    `;

    lucide.createIcons();

    // Set global options template for adding dynamic rows
    window.managerCategoryOptions = categoryOptions;

  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading assets</h2><p>${err.message}</p></div>`;
  } finally {
    if (loader) {
      loader.style.opacity = '0';
      loader.style.pointerEvents = 'none';
    }
  }
}

function toggleManagerRequestDetail(reqId) {
  const row = document.getElementById(`details-row-${reqId}`);
  if (row) {
    row.style.display = row.style.display === 'none' ? 'table-row' : 'none';
  }
}

function showCreateAssetRequestModal() {
  const modal = document.getElementById('req-asset-modal-overlay');
  if (modal) modal.classList.add('show');
}

function hideCreateAssetRequestModal() {
  const modal = document.getElementById('req-asset-modal-overlay');
  if (modal) modal.classList.remove('show');
}

function addRequestItemRow() {
  const container = document.getElementById('req-asset-items-container');
  if (!container) return;

  const newRow = document.createElement('div');
  newRow.className = 'req-item-row';
  newRow.style = 'display:flex; gap:8px; align-items:center;';
  newRow.innerHTML = `
    <select class="form-control req-item-type" style="flex:2;" required>
      <option value="">— Select Category —</option>
      ${window.managerCategoryOptions || ''}
    </select>
    <input type="number" class="form-control req-item-qty" placeholder="Qty" value="1" min="1" max="5" style="flex:0.6; text-align:center;" required />
    <button class="icon-btn" style="color:var(--error); border-color:rgba(239,68,68,0.2);" onclick="removeRequestItemRow(this)">
      <i data-lucide="trash-2" style="width:14px;height:14px;"></i>
    </button>
  `;
  container.appendChild(newRow);
  lucide.createIcons();
}

function removeRequestItemRow(btn) {
  const row = btn.closest('.req-item-row');
  const container = document.getElementById('req-asset-items-container');
  if (container && container.querySelectorAll('.req-item-row').length > 1) {
    row.remove();
  } else {
    showToast('At least one requested category is required.', 'warning');
  }
}

async function triggerSubmitAssetRequest() {
  const employeeId = document.getElementById('req-asset-employee').value;
  const justification = document.getElementById('req-asset-justification').value;
  const requiredDate = document.getElementById('req-asset-date').value;

  if (!employeeId) { showToast('Please select a team member first.', 'error'); return; }
  if (!justification) { showToast('Please provide a business justification.', 'error'); return; }

  const rows = document.querySelectorAll('.req-item-row');
  const items = [];
  let valid = true;

  rows.forEach(row => {
    const type = row.querySelector('.req-item-type').value;
    const qty = parseInt(row.querySelector('.req-item-qty').value);
    if (!type || isNaN(qty) || qty < 1) {
      valid = false;
    } else {
      items.push({ assetType_code: type, quantity: qty });
    }
  });

  if (!valid || !items.length) {
    showToast('Please specify categories and quantities for all item rows.', 'error');
    return;
  }

  const loader = document.getElementById('loading-overlay');
  if (loader) {
    loader.style.opacity = '1';
    loader.style.pointerEvents = 'auto';
  }
  hideCreateAssetRequestModal();

  try {
    await apiCall('/asset-service/createAssetRequest', {
      method: 'POST',
      body: {
        employeeId,
        justification,
        requiredDate: requiredDate || null,
        items
      }
    });

    showToast('Asset request successfully submitted to IT.', 'success');
    await loadView();
  } catch (err) {
    showToast('Submission failed: ' + err.message, 'error');
    console.error(err);
  } finally {
    if (loader) {
      loader.style.opacity = '0';
      loader.style.pointerEvents = 'none';
    }
  }
}

/* ==========================================================================
   Manager Dashboard Components
   ========================================================================== */

// 1. Manager Dashboard View
async function renderManagerDashboard(container) {
  try {
    const stats = await apiCall('/dashboard-service/ManagerDashboard()');
    
    container.innerHTML = `
      <div class="grid-2">
        <!-- Team Size Card -->
        <div class="glass-panel stat-card">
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
            <span class="stat-label">Pending Approval Forms</span>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <!-- Onboarding in Team -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(245, 158, 11, 0.15); color: var(--warning);">
            <i data-lucide="compass"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.onboardingInTeam}</span>
            <span class="stat-label">Team Members in Onboarding</span>
          </div>
        </div>

        <!-- Approvals this month -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(16, 185, 129, 0.15); color: var(--success);">
            <i data-lucide="file-check"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.approvedThisMonth}</span>
            <span class="stat-label">Approvals Done This Month</span>
          </div>
        </div>
      </div>

      <!-- Quick Tips Panel -->
      <div class="glass-panel">
        <div class="panel-header">
          <h2>Manager Work Center</h2>
        </div>
        <p style="color:var(--text-muted); font-size:0.875rem; margin-bottom: 20px;">
          Use the navigation panel to check pending items in your approval workflow, view direct reports' onboarding status, or use the integrated AI Assistant to review skills and match resumes.
        </p>
        <button class="btn-primary" onclick="state.currentPage='approvals'; loadView();">
          <i data-lucide="clipboard-list"></i> Go to Approvals
        </button>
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

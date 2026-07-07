/* ==========================================================================
   Candidate Dashboard Components
   ========================================================================== */

// 1. Dashboard View
// 1. Dashboard View
async function renderCandidateDashboard(container) {
  // Show skeleton loader
  container.innerHTML = renderDashboardSkeleton();
  
  try {
    const [data, profile, notifications] = await Promise.all([
      apiCall('/dashboard-service/CandidateDashboard()'),
      apiCall('/employee-service/MyProfile()'),
      apiCall('/notification-service/MyNotifications()')
    ]);
    
    // Fallback helpers for missing data
    const getOrPlaceholder = (val, placeholder = 'Not Available') => {
      return (val !== undefined && val !== null && String(val).trim() !== '') ? val : placeholder;
    };
    
    const fullName = `${getOrPlaceholder(profile.firstName, '')} ${getOrPlaceholder(profile.lastName, '')}`.trim() || 'Not Available';
    const email = getOrPlaceholder(profile.email);
    const phone = getOrPlaceholder(profile.phone);
    
    let addressText = 'Not Available';
    if (profile.address) {
      const addr = profile.address;
      const parts = [
        addr.street,
        addr.city,
        addr.state,
        addr.zipCode,
        addr.country?.name || addr.country_code
      ].filter(Boolean);
      if (parts.length > 0) {
        addressText = parts.join(', ');
      }
    }
    
    const employeeId = getOrPlaceholder(profile.employeeId, 'Not Assigned');
    const departmentName = profile.department?.name ? profile.department.name : 'Not Assigned';
    const designationName = profile.designation ? `${profile.designation.name} ${profile.designation.level ? `(${profile.designation.level})` : ''}`.trim() : 'Not Assigned';
    const locationName = profile.location ? `${profile.location.name} - ${profile.location.city || ''}`.replace(/ - $/, '').trim() : 'Not Assigned';
    
    const managerText = profile.manager ? `${profile.manager.firstName} ${profile.manager.lastName} (${profile.manager.email || 'No email'})` : 'Not Assigned';
    const hrText = profile.assignedHR ? `${profile.assignedHR.firstName} ${profile.assignedHR.lastName} (${profile.assignedHR.email || 'No email'})` : 'Not Assigned';
    
    const dateOfJoining = profile.dateOfJoining ? new Date(profile.dateOfJoining).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : 'Not Available';
    const empStatus = getOrPlaceholder(profile.status);
    const candidateRole = getOrPlaceholder(profile.role);
    const onboardingStatus = getOrPlaceholder(data.onboardingStatus, 'Not Started');
    const teamText = profile.department?.name ? `${profile.department.name} Team` : 'Not Assigned';
    
    const greeting = getGreeting();
    
    // Dashboard Layout: Vertically Stacking 1-column segments
    container.innerHTML = `
      <!-- Greeting Banner -->
      <div class="greeting-banner">
        <div>
          <h1>${greeting}, ${fullName}!</h1>
          <p>Welcome to your onboarding cockpit. Track milestones, upload required documentation, and manage your asset allocations.</p>
        </div>
        <div style="font-size: 2.5rem;">👋</div>
      </div>

      <!-- Overview Stats -->
      <div class="grid-3" style="margin-bottom: 24px;">
        <!-- Pending Tasks Card -->
        <div class="glass-panel stat-card" style="padding: 20px; cursor: pointer;" onclick="state.currentPage='tasks'; loadView();">
          <div class="stat-icon" style="background-color: rgba(245, 158, 11, 0.15); color: var(--warning); width: 40px; height: 40px; min-width: 40px;">
            <i data-lucide="check-square" style="width: 18px; height: 18px;"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num" style="font-size: 1.5rem;">${data.pendingTasks}</span>
            <span class="stat-label" style="font-size: 0.75rem;">Pending Tasks</span>
          </div>
        </div>

        <!-- Documents Card -->
        <div class="glass-panel stat-card" style="padding: 20px; cursor: pointer;" onclick="state.currentPage='documents'; loadView();">
          <div class="stat-icon" style="background-color: rgba(16, 185, 129, 0.15); color: var(--success); width: 40px; height: 40px; min-width: 40px;">
            <i data-lucide="file-text" style="width: 18px; height: 18px;"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num" style="font-size: 1.5rem;">${data.verifiedDocuments} / ${data.uploadedDocuments}</span>
            <span class="stat-label" style="font-size: 0.75rem;">Verified Documents</span>
          </div>
        </div>

        <!-- Assets Card -->
        <div class="glass-panel stat-card" style="padding: 20px; cursor: pointer;" onclick="state.currentPage='assets'; loadView();">
          <div class="stat-icon" style="background-color: rgba(6, 182, 212, 0.15); color: var(--info); width: 40px; height: 40px; min-width: 40px;">
            <i data-lucide="laptop" style="width: 18px; height: 18px;"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num" style="font-size: 1.5rem;">${data.allocatedAssets}</span>
            <span class="stat-label" style="font-size: 0.75rem;">Allocated Hardware</span>
          </div>
        </div>
      </div>

      <!-- Onboarding Progress -->
      <div class="glass-panel progress-card" style="margin-bottom: 24px;">
        <div class="progress-header">
          <span>Overall Onboarding Progress</span>
          <strong>${data.onboardingProgress}%</strong>
        </div>
        <div class="progress-bar-container" style="height: 10px;">
          <div class="progress-bar" style="width: ${data.onboardingProgress}%"></div>
        </div>
      </div>

      <!-- Employee Profile Hub -->
      <div class="glass-panel" style="display: flex; flex-direction: column; gap: 24px; padding: 30px; margin-bottom: 24px;">
        <div class="panel-header" style="border-bottom: var(--glass-border); padding-bottom: 12px; margin-bottom: 0;">
          <h2>
            <i data-lucide="shield-check" style="display:inline-block; vertical-align:middle; margin-right:8px; stroke:var(--primary); width: 20px; height: 20px;"></i> 
            Employee Profile Hub
          </h2>
          <span class="badge badge-success" style="background:var(--primary-glow); color:var(--primary); border:var(--glass-border);">Verified Context</span>
        </div>

        <!-- Section 1: Personal Information -->
        <div style="border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 16px;">
          <h3 style="font-size: 0.9rem; font-weight: 600; color: var(--primary); margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">
            <i data-lucide="user" style="width: 15px; height: 15px;"></i> Personal Information
          </h3>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px 20px; font-size: 0.85rem;">
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Full Name</span>
              <strong style="color: var(--text-main); font-size: 0.9rem;">${fullName}</strong>
            </div>
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Official Email</span>
              <strong style="color: var(--text-main); font-size: 0.9rem; word-break: break-all;">${email}</strong>
            </div>
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Phone Number</span>
              <strong style="color: var(--text-main); font-size: 0.9rem;">${phone}</strong>
            </div>
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Mailing Address</span>
              <strong style="color: var(--text-main); font-size: 0.9rem; font-weight: 500; line-height: 1.4;">${addressText}</strong>
            </div>
          </div>
        </div>

        <!-- Section 2: Organization Details -->
        <div style="border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 16px;">
          <h3 style="font-size: 0.9rem; font-weight: 600; color: var(--primary); margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">
            <i data-lucide="building" style="width: 15px; height: 15px;"></i> Organization Details
          </h3>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px 20px; font-size: 0.85rem;">
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Employee ID</span>
              <strong style="color: var(--text-main); font-family: monospace; font-size: 0.95rem;">${employeeId}</strong>
            </div>
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Department</span>
              <strong style="color: var(--text-main); font-size: 0.9rem;">${departmentName}</strong>
            </div>
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Designation</span>
              <strong style="color: var(--text-main); font-size: 0.9rem;">${designationName}</strong>
            </div>
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Office Location</span>
              <strong style="color: var(--text-main); font-size: 0.9rem;">${locationName}</strong>
            </div>
          </div>
        </div>

        <!-- Section 3: Reporting Structure -->
        <div style="border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 16px;">
          <h3 style="font-size: 0.9rem; font-weight: 600; color: var(--primary); margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">
            <i data-lucide="git-merge" style="width: 15px; height: 15px;"></i> Reporting Structure
          </h3>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px 20px; font-size: 0.85rem;">
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Reporting Manager</span>
              <strong style="color: var(--text-main); font-size: 0.9rem;">${managerText}</strong>
            </div>
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Assigned HR Representative</span>
              <strong style="color: var(--text-main); font-size: 0.9rem;">${hrText}</strong>
            </div>
          </div>
        </div>

        <!-- Section 4: Employment Details -->
        <div>
          <h3 style="font-size: 0.9rem; font-weight: 600; color: var(--primary); margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">
            <i data-lucide="briefcase" style="width: 15px; height: 15px;"></i> Employment Details
          </h3>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px 20px; font-size: 0.85rem;">
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Date of Joining</span>
              <strong style="color: var(--text-main); font-size: 0.9rem;">${dateOfJoining}</strong>
            </div>
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Candidate Role</span>
              <strong style="color: var(--text-main); font-size: 0.9rem;">${candidateRole}</strong>
            </div>
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Employment Status</span>
              <span class="badge badge-success" style="margin-top: 2px;">${empStatus}</span>
            </div>
            <div>
              <span style="display: block; color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">Team Assignment</span>
              <strong style="color: var(--text-main); font-size: 0.9rem;">${teamText}</strong>
            </div>
          </div>
        </div>
      </div>

      <!-- Quick Actions Grid Section -->
      <div class="glass-panel" style="margin-bottom: 24px;">
        <div class="panel-header" style="margin-bottom: 16px;">
          <h2><i data-lucide="zap" style="display:inline; margin-right:8px; width: 18px; height: 18px; color: var(--primary);"></i> Quick Cockpit Actions</h2>
        </div>
        <div class="quick-actions-grid">
          <div class="quick-action-btn" onclick="state.currentPage='tasks'; loadView();">
            <i data-lucide="check-square"></i>
            <span>View Tasks</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='documents'; loadView();">
            <i data-lucide="file-text"></i>
            <span>Upload Docs</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='assets'; loadView();">
            <i data-lucide="laptop"></i>
            <span>My Assets</span>
          </div>
        </div>
      </div>

      <!-- Interactive Widgets Row (Timeline, Notifications, Announcements) -->
      <div class="grid-2">
        <div style="display:flex; flex-direction:column; gap:24px;">
          ${renderActivityTimeline(notifications)}
          ${renderNotificationsPanel(notifications)}
        </div>
        <div style="display:flex; flex-direction:column; gap:24px;">
          ${renderAnnouncementSection('candidate')}
        </div>
      </div>
    `;
    
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error</h2><p>${err.message}</p></div>`;
  }
}

// 2. Tasks List View
async function renderCandidateTasks(container) {
  try {
    const tasks = await apiCall('/task-service/MyTasks()');
    const pendingTasks = tasks.filter(t => t.status === 'Pending');
    
    let listHtml = '';
    
    if (pendingTasks.length === 0) {
      listHtml = '<div class="notif-empty">ðŸŽ‰ All onboarding tasks completed!</div>';
    } else {
      pendingTasks.forEach(task => {
        listHtml += `
          <div class="task-item">
            <div class="task-checkbox-custom" onclick="triggerCompleteTask('${task.ID}')" title="Mark as Completed">
              <i data-lucide="square"></i>
            </div>
            <div class="task-body">
              <span class="task-title">${task.title}</span>
              <span class="task-desc">${task.description}</span>
              <div class="task-meta">
                <span class="badge badge-medium">Due: ${task.dueDate}</span>
                <span class="badge badge-low">${task.taskType}</span>
              </div>
            </div>
          </div>
        `;
      });
    }

    container.innerHTML = `
      <div class="glass-panel">
        <div class="panel-header">
          <h2>Pending Tasks</h2>
          <span class="badge badge-high">${pendingTasks.length} Action Items</span>
        </div>
        <div class="task-list">
          ${listHtml}
        </div>
      </div>
    `;
    
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading tasks</h2><p>${err.message}</p></div>`;
  }
}

// Complete Task Action
async function triggerCompleteTask(taskId) {
  const comment = prompt('Enter comments for task completion (optional):');
  if (comment === null) return; // Cancelled
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    await apiCall('/task-service/completeTask', {
      method: 'POST',
      body: { taskId, comments: comment || 'Completed by candidate' }
    });
    showToast('Task completed successfully!', 'success');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// 3. Document Upload â€” Request-Dri// 3. Document Upload — Request-Driven Only
async function renderCandidateDocuments(container) {
  try {
    const [pendingRequests, uploadedDocs] = await Promise.all([
      apiCall('/document-service/MyDocumentRequests()'),
      apiCall('/document-service/MyDocuments()')
    ]);

    // --- Pending Requests Panel ---
    let requestCards = '';
    const activeRequests = pendingRequests.filter(r => r.status === 'Pending' || r.status === 'CorrectionsRequested' || r.status === 'Rejected');
    const otherRequests = pendingRequests.filter(r => r.status !== 'Pending' && r.status !== 'CorrectionsRequested' && r.status !== 'Rejected');

    if (activeRequests.length === 0) {
      requestCards = `
        <div class="notif-empty" style="padding:32px;text-align:center;">
          <i data-lucide="inbox" style="width:40px;height:40px;color:var(--text-muted);display:block;margin:0 auto 12px;"></i>
          <p style="color:var(--text-muted);">No document requests from HR yet. You'll be notified when HR requires documents from you.</p>
        </div>`;
    } else {
      activeRequests.forEach(req => {
        const dueDateStr = req.dueDate ? new Date(req.dueDate).toLocaleDateString() : 'No deadline';
        const isCorrection = req.status === 'CorrectionsRequested' || req.status === 'Rejected';
        const badgeClass = isCorrection ? 'badge-high' : 'badge-medium';
        const statusLabel = isCorrection ? 'Correction Required' : 'Pending';
        const borderStyle = isCorrection ? 'border-left:3px solid var(--danger);' : 'border-left:3px solid var(--warning);';
        
        let remarksHtml = '';
        if (isCorrection && req.remarks) {
          remarksHtml = `
            <div style="background:rgba(239,68,68,0.06); border:1px dashed rgba(239,68,68,0.25); border-radius:6px; padding:10px; margin-top:8px; font-size:0.8rem; color:var(--danger);">
              <strong>HR Remarks:</strong> ${req.remarks}
            </div>
          `;
        } else if (req.description) {
          remarksHtml = `
            <p style="margin:4px 0 0;font-size:0.8rem;color:var(--text-muted);">${req.description}</p>
          `;
        }

        requestCards += `
          <div class="glass-panel" style="${borderStyle}margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;">
              <div style="flex:1;">
                <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">
                  <span class="badge ${badgeClass}">${statusLabel}</span>
                  <span class="badge badge-low">${req.documentName || req.documentType || 'Document'}</span>
                  ${req.isMandatory ? '<span class="badge badge-high" style="background:rgba(239,68,68,0.1);color:var(--danger);border:1px solid rgba(239,68,68,0.2);">Mandatory</span>' : '<span class="badge badge-low">Optional</span>'}
                </div>
                <p style="margin:0 0 4px;font-weight:600;color:var(--text-primary);">${req.requestReason || 'Please upload the requested document.'}</p>
                <p style="margin:0;font-size:0.8rem;color:var(--text-muted);">
                  <i data-lucide="calendar" style="width:12px;height:12px;display:inline;vertical-align:middle;"></i>
                  Due: <strong>${dueDateStr}</strong> &nbsp;·&nbsp; Requested by: <strong>${req.requestedBy || 'HR'}</strong>
                </p>
                ${remarksHtml}
              </div>
              <button class="btn-primary" style="white-space:nowrap; ${isCorrection ? 'background:var(--danger);' : ''}" onclick="showUploadModalForRequest('${req.ID}', '${req.documentName || req.documentType || ''}', '${(req.description || req.requestReason || '').replace(/'/g, '')}', '${(req.remarks || '').replace(/'/g, '')}')">
                <i data-lucide="upload-cloud" style="width:14px;height:14px;"></i> ${isCorrection ? 'Re-upload Document' : 'Upload Document'}
              </button>
            </div>
          </div>`;
      });
    }

    // Show fulfilled/cancelled ones in a compact table
    if (otherRequests.length > 0) {
      let otherRows = '';
      otherRequests.forEach(req => {
        let badge = req.status === 'Fulfilled' ? 'success' : 'high';
        otherRows += `
          <tr>
            <td><span class="badge badge-low">${req.documentName || req.documentType || 'N/A'}</span></td>
            <td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${req.requestReason || '—'}</td>
            <td>${req.dueDate ? new Date(req.dueDate).toLocaleDateString() : 'N/A'}</td>
            <td><span class="badge badge-${badge}">${req.status}</span></td>
          </tr>`;
      });
      requestCards += `
        <div class="premium-table-wrapper" style="margin-top:16px;">
          <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px;">Completed Requests</p>
          <table class="premium-table">
            <thead><tr><th>Type</th><th>Reason</th><th>Due</th><th>Status</th></tr></thead>
            <tbody>${otherRows}</tbody>
          </table>
        </div>`;
    }

    // --- Uploaded Documents Table ---
    let docsTableRows = '';
    if (uploadedDocs.length === 0) {
      docsTableRows = `<tr><td colspan="7" class="notif-empty">No documents uploaded yet.</td></tr>`;
    } else {
      uploadedDocs.forEach(doc => {
        let statusBadge = 'low';
        if (doc.status === 'Verified' || doc.status === 'Approved') statusBadge = 'success';
        if (doc.status === 'Rejected' || doc.status === 'ApprovalRejected') statusBadge = 'high';
        if (doc.status === 'UnderReview' || doc.status === 'ForwardedForApproval') statusBadge = 'medium';

        const versionStr = doc.version ? `V${doc.version} ${doc.isLatest ? '(Latest)' : '(Archived)'}` : 'V1';
        const remarksStr = doc.verificationComments || '—';
        const uploadDateStr = new Date(doc.uploadDate || doc.createdAt).toLocaleString();

        docsTableRows += `
          <tr style="${!doc.isLatest ? 'opacity: 0.65; background: var(--bg-hover);' : ''}">
            <td><strong>${doc.fileName}</strong></td>
            <td><span class="badge badge-low">${doc.documentType_code || 'Other'}</span></td>
            <td><span class="badge badge-${statusBadge}">${doc.status || 'Uploaded'}</span></td>
            <td><span style="font-size: 0.8rem; font-weight: 600;">${versionStr}</span></td>
            <td style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${remarksStr}">${remarksStr}</td>
            <td>${uploadDateStr}</td>
            <td>
              <button class="btn-secondary" style="padding: 4px 10px; font-size: 0.75rem;" onclick="triggerDownloadDoc('${doc.ID}', '${doc.fileName}')">
                <i data-lucide="download" style="width:12px; height:12px;"></i> Download
              </button>
            </td>
          </tr>`;
      });
    }

    container.innerHTML = `
      <!-- Pending Requests Panel -->
      <div class="glass-panel" style="margin-bottom:1.5rem;">
        <div class="panel-header">
          <div>
            <h2 style="margin:0;">Pending Document Requests</h2>
            <p style="color:var(--text-muted);font-size:0.8rem;margin:4px 0 0;">Upload documents in response to HR requests</p>
          </div>
          <span class="badge badge-medium" style="font-size:0.85rem;padding:6px 14px;">${activeRequests.length} Pending</span>
        </div>
        <div style="padding:8px 0;">
          ${requestCards}
        </div>
      </div>

      <!-- Uploaded Documents Table -->
      <div class="glass-panel">
        <div class="panel-header">
          <h2>My Uploaded Documents</h2>
        </div>
        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>File Name</th>
                <th>Type</th>
                <th>Status</th>
                <th>Version</th>
                <th>HR Remarks</th>
                <th>Uploaded At</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${docsTableRows}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Upload Document Modal -->
      <div class="modal-overlay" id="upload-doc-modal" onclick="if(event.target===this)hideUploadModal()">
        <div class="modal" style="max-width:480px;">
          <div class="modal-header">
            <h3><i data-lucide="upload-cloud" style="width:18px;height:18px;vertical-align:middle;margin-right:6px;"></i>Upload Document</h3>
            <button class="icon-btn" onclick="hideUploadModal()"><i data-lucide="x"></i></button>
          </div>
          <div class="modal-body">
            <div class="glass-panel" style="background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.25);padding:12px;margin-bottom:16px;">
              <p style="margin:0;font-size:0.85rem;font-weight:600;color:var(--warning);">Requested: <span id="upload-modal-type"></span></p>
              <p style="margin:4px 0 0;font-size:0.8rem;color:var(--text-muted);" id="upload-modal-reason"></p>
            </div>
            <input type="hidden" id="upload-request-id" />
            <div class="form-group">
              <label>Select File</label>
              <div class="upload-area" id="modal-dropzone">
                <i data-lucide="upload-cloud" style="width:32px;height:32px;color:var(--primary);margin-bottom:8px;"></i>
                <p style="margin:0;font-size:0.85rem;font-weight:600;">Drag & Drop or Click to Upload</p>
                <p style="margin:4px 0 0;font-size:0.75rem;color:var(--text-muted);">PDF, PNG, JPG, DOCX (Max 10MB)</p>
                <input type="file" id="modal-file-uploader" style="display:none;" accept=".pdf,.png,.jpg,.jpeg,.docx" />
              </div>
              <div id="modal-file-name" style="margin-top:8px;font-size:0.8rem;color:var(--primary);font-weight:600;"></div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-secondary" onclick="hideUploadModal()">Cancel</button>
            <button class="btn-primary" id="modal-submit-btn">
              <i data-lucide="shield-check" style="width:14px;height:14px;"></i> Submit Document
            </button>
          </div>
        </div>
      </div>
    `;

    lucide.createIcons();

    // Wire up upload modal file picker
    const dropzone = document.getElementById('modal-dropzone');
    const uploader = document.getElementById('modal-file-uploader');
    const fileNameDisplay = document.getElementById('modal-file-name');
    const submitBtn = document.getElementById('modal-submit-btn');
    let activeFile = null;

    dropzone.addEventListener('click', () => uploader.click());
    uploader.addEventListener('change', e => {
      if (e.target.files.length > 0) {
        const file = e.target.files[0];
        // Enforce 10MB limit (10 * 1024 * 1024 bytes)
        if (file.size > 10 * 1024 * 1024) {
          showToast('File size exceeds the 10MB limit.', 'error');
          uploader.value = '';
          fileNameDisplay.textContent = '';
          activeFile = null;
          return;
        }
        activeFile = file;
        fileNameDisplay.textContent = `Selected: ${activeFile.name} (${Math.round(activeFile.size / 1024)} KB)`;
      }
    });

    submitBtn.addEventListener('click', async () => {
      const requestId = document.getElementById('upload-request-id').value;
      if (!activeFile) { showToast('Please select a file first.', 'error'); return; }
      if (activeFile.size > 10 * 1024 * 1024) { showToast('File size must be under 10MB.', 'error'); return; }
      if (!requestId) { showToast('No document request linked.', 'error'); return; }

      const loader = document.getElementById('loading-overlay');
      loader.style.opacity = '1';
      loader.style.pointerEvents = 'auto';
      hideUploadModal();

      try {
        const formData = new FormData();
        formData.append('requestId', requestId);
        formData.append('file', activeFile);

        const response = await fetch('/api/upload', {
          method: 'POST',
          headers: {
            'Authorization': `Basic ${state.authToken}`
          },
          body: formData
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.error || 'Upload failed');
        }

        showToast('Document uploaded successfully! HR has been notified.', 'success');
        activeFile = null;
        await loadView();
      } catch (err) {
        showToast(err.message || 'Upload failed.', 'error');
        console.error(err);
      } finally {
        loader.style.opacity = '0';
        loader.style.pointerEvents = 'none';
      }
    });

  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading documents</h2><p>${err.message}</p></div>`;
  }
}

// Show upload modal pre-filled for a specific request
function showUploadModalForRequest(requestId, docType, reason, remarks) {
  document.getElementById('upload-request-id').value = requestId;
  document.getElementById('upload-modal-type').textContent = docType || 'Document';
  
  let reasonText = reason || '';
  if (remarks) {
    reasonText += ` (HR Rejection Remarks: "${remarks}")`;
  }
  document.getElementById('upload-modal-reason').textContent = reasonText;
  document.getElementById('modal-file-name').textContent = '';
  document.getElementById('modal-file-uploader').value = '';
  document.getElementById('upload-doc-modal').classList.add('show');
  lucide.createIcons();
}
function hideUploadModal() {
  document.getElementById('upload-doc-modal').classList.remove('show');
}
// Convert files helper
const toBase64 = file => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.readAsDataURL(file);
  reader.onload = () => resolve(reader.result);
  reader.onerror = error => reject(error);
});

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
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(blob);
    link.download = fileName;
    link.click();
    showToast(`Downloaded ${fileName}`, 'success');
  } catch (err) {
    showToast(err.message || 'Download failed.', 'error');
    console.error(err);
  }
}

// 4. Candidate Asset Receipts
async function renderCandidateAssets(container) {
  try {
    const allocations = await apiCall(`/asset-service/EmployeeAssets(employeeId=${state.candidateId})`);
    const requests = await apiCall(`/asset-service/AssetRequests?$expand=items($expand=assetType)&$orderby=requestDate desc`);
    
    let rowsHtml = '';
    if (allocations.length === 0) {
      rowsHtml = `<tr><td colspan="6" class="notif-empty">No hardware allocations provisioned yet.</td></tr>`;
    } else {
      allocations.forEach(alloc => {
        let statusBadge = 'low';
        if (alloc.status === 'Active' || alloc.status === 'Allocated') statusBadge = 'success';
        else if (alloc.status === 'Reserved') statusBadge = 'medium';
        else if (alloc.status === 'Handed Over') statusBadge = 'medium';
        else if (alloc.status === 'IssueReported') statusBadge = 'high';
        else if (alloc.status === 'Returned') statusBadge = 'low';
        
        let actions = '';
        if (alloc.status === 'Handed Over') {
          actions = `
            <div style="display:flex; gap:6px;">
              <button class="btn-primary" style="padding: 4px 8px; font-size: 0.7rem; background:var(--success); border:none;" onclick="triggerConfirmReceipt('${alloc.ID}')">
                Confirm Receipt
              </button>
              <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.7rem; color:var(--error); border-color:rgba(239,68,68,0.2);" onclick="showReportIssueModal('${alloc.ID}')">
                Report Issue
              </button>
            </div>
          `;
        } else if (alloc.status === 'Reserved') {
          actions = `<span style="color:var(--warning); font-size:0.75rem;">⏳ Preparing Handover</span>`;
        } else if (alloc.status === 'IssueReported') {
          actions = `<span style="color:var(--error); font-size:0.75rem; font-weight:600;">⚠️ Issue Filed (${alloc.reportedIssue})</span>`;
        } else {
          actions = `<span style="color:var(--success); font-weight:600; font-size:0.8rem;">Confirmed <i data-lucide="check-circle" style="width:12px; height:12px; display:inline;"></i></span>`;
        }

        rowsHtml += `
          <tr>
            <td><strong>${alloc.asset?.model || 'Generic Device'}</strong></td>
            <td><span class="badge badge-low">${alloc.asset?.assetType_code || 'Hardware'}</span></td>
            <td><code>${alloc.asset?.serialNumber || 'N/A'}</code></td>
            <td><span class="badge badge-${statusBadge}">${alloc.status === 'IssueReported' ? 'Issue Reported' : alloc.status}</span></td>
            <td>${alloc.allocationDate || 'Pending'}</td>
            <td>${actions}</td>
          </tr>
        `;
      });
    }

    let requestsHtml = '';
    if (requests.length === 0) {
      requestsHtml = `<div class="notif-empty" style="padding: 20px; text-align: center; color: var(--text-muted);">No hardware requests in progress.</div>`;
    } else {
      requests.forEach(req => {
        let statusBadge = 'low';
        if (req.status === 'Submitted') statusBadge = 'info';
        else if (req.status === 'Approved' || req.status === 'Active') statusBadge = 'success';
        else if (req.status === 'Rejected') statusBadge = 'high';
        else if (req.status === 'Employee Confirmation Pending') statusBadge = 'medium';

        let itemsListHtml = '';
        if (req.items && req.items.length > 0) {
          req.items.forEach(item => {
            let itemStatusBadge = 'low';
            if (item.status === 'Pending') itemStatusBadge = 'info';
            else if (item.status === 'Approved' || item.status === 'Confirmed') itemStatusBadge = 'success';
            else if (item.status === 'Rejected') itemStatusBadge = 'high';
            else if (item.status === 'Handed Over') itemStatusBadge = 'medium';

            itemsListHtml += `
              <div style="display:flex; justify-content:space-between; align-items:center; padding: 8px 12px; background: rgba(255,255,255,0.03); border-radius: 6px; margin-bottom: 6px; border: 1px solid rgba(255,255,255,0.05);">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="font-weight:600; font-size:0.85rem; color: var(--text-color);">${item.assetType?.name || item.assetType_code}</span>
                  <span style="color:var(--text-muted); font-size:0.75rem;">(Qty: ${item.quantity})</span>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span class="badge badge-${itemStatusBadge}" style="font-size:0.7rem;">${item.status}</span>
                  ${item.remarks ? `<span style="font-size:0.75rem; color:var(--text-muted); font-style:italic;">"${item.remarks}"</span>` : ''}
                </div>
              </div>
            `;
          });
        }

        requestsHtml += `
          <div class="glass-panel" style="margin-bottom: 16px; padding: 16px; border: 1px solid rgba(255,255,255,0.08);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; border-bottom:1px solid rgba(255,255,255,0.05); padding-bottom:10px;">
              <div>
                <span style="font-size:0.75rem; color:var(--text-muted);">Request ID: <code>${req.ID.substring(0, 8)}</code></span>
                <span style="margin-left: 12px; font-size:0.75rem; color:var(--text-muted);">Requested: ${req.requestDate ? new Date(req.requestDate).toLocaleDateString() : 'N/A'}</span>
              </div>
              <span class="badge badge-${statusBadge}" style="font-size:0.75rem; font-weight:600;">Request: ${req.status}</span>
            </div>
            ${req.justification ? `<p style="font-size:0.8rem; color:var(--text-muted); margin-bottom:12px; font-style:italic;">Justification: "${req.justification}"</p>` : ''}
            <div>
              <h4 style="font-size:0.8rem; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-muted); margin-bottom:8px;">Requested Items</h4>
              ${itemsListHtml}
            </div>
          </div>
        `;
      });
    }

    container.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:24px;">
        <!-- 1. Assigned Hardware Panel -->
        <div class="glass-panel">
          <div class="panel-header">
            <h2>My Assigned Hardware</h2>
            <p style="color:var(--text-muted); font-size:0.8rem;">Confirm receipt once you have physical possession of the devices, or report any issues to IT.</p>
          </div>
          <div class="premium-table-wrapper">
            <table class="premium-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Category</th>
                  <th>Serial Number</th>
                  <th>Allocation Status</th>
                  <th>Date Assigned</th>
                  <th>Receipt Handshake</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        </div>

        <!-- 2. Hardware Requests Panel -->
        <div class="glass-panel">
          <div class="panel-header">
            <h2>My Hardware Requests</h2>
            <p style="color:var(--text-muted); font-size:0.8rem;">Track updates on equipment requested for you by your manager.</p>
          </div>
          <div style="margin-top:16px;">
            ${requestsHtml}
          </div>
        </div>
      </div>

      <!-- Report Issue Modal -->
      <div class="modal-overlay" id="report-issue-modal-overlay">
        <div class="modal" style="max-width:440px;">
          <div class="modal-header">
            <h3><i data-lucide="alert-triangle" style="display:inline; vertical-align:middle; margin-right:6px; color:var(--error);"></i>Report Asset Issue to IT</h3>
            <button class="icon-btn" onclick="hideReportIssueModal()"><i data-lucide="x"></i></button>
          </div>
          <div class="modal-body" style="display:flex; flex-direction:column; gap:16px;">
            <input type="hidden" id="report-issue-alloc-id" />
            
            <div class="form-group">
              <label for="report-issue-type">Select Issue Type *</label>
              <select id="report-issue-type" class="form-control" required>
                <option value="">— Select Issue Category —</option>
                <option value="WrongAsset">Wrong Asset / Different Model</option>
                <option value="DamagedAsset">Damaged / Scratched / Cracked</option>
                <option value="DefectiveHardware">Defective Hardware (Won't Boot/Broken)</option>
                <option value="IncorrectSerial">Incorrect Serial Number Printed</option>
                <option value="MissingAccessories">Missing Accessories (Power Charger, Adapter)</option>
                <option value="Other">Other Issues</option>
              </select>
            </div>

            <div class="form-group">
              <label for="report-issue-details">Describe the Issue in Detail *</label>
              <textarea id="report-issue-details" class="form-control" placeholder="Provide details about what is wrong with the device..." rows="4" required></textarea>
            </div>

            <div class="form-group">
              <label for="report-issue-comments">Additional Comments (Optional)</label>
              <input type="text" id="report-issue-comments" class="form-control" placeholder="Package had open seal when handed over." />
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-secondary" onclick="hideReportIssueModal()">Cancel</button>
            <button class="btn-primary" style="background:var(--error); border-color:var(--error);" onclick="triggerReportIssueSubmit()">File Ticket & Report Issue</button>
          </div>
        </div>
      </div>
    `;
    
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading assets</h2><p>${err.message}</p></div>`;
  }
}

// Receipt Confirmed Action
async function triggerConfirmReceipt(allocationId) {
  const comment = prompt('Enter confirmation comments (optional):') || 'Confirmed receipt. Device is in excellent condition.';
  
  const loader = document.getElementById('loading-overlay');
  if (loader) {
    loader.style.opacity = '1';
    loader.style.pointerEvents = 'auto';
  }
  
  try {
    await apiCall('/asset-service/confirmAssetReceiptWithIssue', {
      method: 'POST',
      body: {
        allocationId,
        status: 'Active',
        issueType: '',
        issueDetails: '',
        comments: comment
      }
    });
    showToast('Asset receipt confirmed successfully!', 'success');
    await loadView();
  } catch (err) {
    showToast('Failed to confirm receipt: ' + err.message, 'error');
    console.error(err);
  } finally {
    if (loader) {
      loader.style.opacity = '0';
      loader.style.pointerEvents = 'none';
    }
  }
}

function showReportIssueModal(allocationId) {
  const modal = document.getElementById('report-issue-modal-overlay');
  if (modal) {
    document.getElementById('report-issue-alloc-id').value = allocationId;
    modal.classList.add('show');
  }
}

function hideReportIssueModal() {
  const modal = document.getElementById('report-issue-modal-overlay');
  if (modal) modal.classList.remove('show');
}

async function triggerReportIssueSubmit() {
  const allocationId = document.getElementById('report-issue-alloc-id').value;
  const issueType = document.getElementById('report-issue-type').value;
  const issueDetails = document.getElementById('report-issue-details').value;
  const comments = document.getElementById('report-issue-comments').value;

  if (!issueType) { showToast('Please select an issue category.', 'error'); return; }
  if (!issueDetails) { showToast('Please describe the details of the issue.', 'error'); return; }

  const loader = document.getElementById('loading-overlay');
  if (loader) {
    loader.style.opacity = '1';
    loader.style.pointerEvents = 'auto';
  }
  hideReportIssueModal();

  try {
    await apiCall('/asset-service/confirmAssetReceiptWithIssue', {
      method: 'POST',
      body: {
        allocationId,
        status: 'IssueReported',
        issueType,
        issueDetails,
        comments: comments || 'Issue reported during receipt handshake.'
      }
    });

    showToast('Issue ticket successfully filed with IT support.', 'warning');
    await loadView();
  } catch (err) {
    showToast('Failed to file issue: ' + err.message, 'error');
    console.error(err);
  } finally {
    if (loader) {
      loader.style.opacity = '0';
      loader.style.pointerEvents = 'none';
    }
  }
}

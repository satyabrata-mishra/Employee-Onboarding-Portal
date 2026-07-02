/* ==========================================================================
   Candidate Dashboard Components
   ========================================================================== */

// 1. Dashboard View
async function renderCandidateDashboard(container) {
  try {
    const data = await apiCall('/dashboard-service/CandidateDashboard()');
    
    container.innerHTML = `
      <div class="grid-2">
        <!-- Profile Card -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(99, 102, 241, 0.15)">
            <i data-lucide="user"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${data.employeeName}</span>
            <span class="stat-label">Onboarding Status: <strong style="color:var(--primary);">${data.onboardingStatus}</strong></span>
          </div>
        </div>

        <!-- Progress Card -->
        <div class="glass-panel progress-card">
          <div class="progress-header">
            <span>Onboarding Progress</span>
            <span>${data.onboardingProgress}%</span>
          </div>
          <div class="progress-bar-container">
            <div class="progress-bar" style="width: ${data.onboardingProgress}%"></div>
          </div>
        </div>
      </div>

      <div class="grid-3">
        <!-- Pending Tasks Card -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(245, 158, 11, 0.15); color: var(--warning);">
            <i data-lucide="check-square"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${data.pendingTasks}</span>
            <span class="stat-label">Pending Tasks</span>
          </div>
        </div>

        <!-- Documents Card -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(16, 185, 129, 0.15); color: var(--success);">
            <i data-lucide="file-text"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${data.verifiedDocuments} / ${data.uploadedDocuments}</span>
            <span class="stat-label">Verified / Uploaded Documents</span>
          </div>
        </div>

        <!-- Assets Card -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(6, 182, 212, 0.15); color: var(--info);">
            <i data-lucide="laptop"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${data.allocatedAssets}</span>
            <span class="stat-label">Allocated Hardware</span>
          </div>
        </div>
      </div>

      <!-- Quick Actions Panel -->
      <div class="glass-panel">
        <div class="panel-header">
          <h2>Get Started</h2>
        </div>
        <p style="color:var(--text-muted); margin-bottom: 20px; font-size:0.875rem;">
          Welcome to your onboarding portal! Please review the sections in the sidebar to complete your profile tasks, upload required documents, and confirm your asset provisions.
        </p>
        <div style="display:flex; gap:16px;">
          <button class="btn-primary" onclick="state.currentPage='tasks'; loadView();">
            <i data-lucide="check-square"></i> View My Tasks
          </button>
          <button class="btn-secondary" onclick="state.currentPage='documents'; loadView();">
            <i data-lucide="file-text"></i> Upload Documents
          </button>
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
      listHtml = '<div class="notif-empty">🎉 All onboarding tasks completed!</div>';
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

// 3. Document Upload and List View
async function renderCandidateDocuments(container) {
  try {
    const docs = await apiCall('/document-service/MyDocuments()');
    
    // Fetch document types for drop-down value help
    const docTypes = await apiCall('/master-data-service/ActiveDocumentTypes()');
    
    let docTypesOptions = '';
    docTypes.forEach(dt => {
      docTypesOptions += `<option value="${dt.code}">${dt.name} - ${dt.description}</option>`;
    });

    let docsTableRows = '';
    if (docs.length === 0) {
      docsTableRows = `<tr><td colspan="5" class="notif-empty">No documents uploaded yet.</td></tr>`;
    } else {
      docs.forEach(doc => {
        let statusBadge = 'low';
        if (doc.status === 'Verified') statusBadge = 'success';
        if (doc.status === 'Rejected') statusBadge = 'high';
        if (doc.status === 'UnderReview') statusBadge = 'medium';
        
        docsTableRows += `
          <tr>
            <td><strong>${doc.fileName}</strong></td>
            <td><span class="badge badge-low">${doc.documentType_code || 'Other'}</span></td>
            <td><span class="badge badge-${statusBadge}">${doc.status || 'Uploaded'}</span></td>
            <td>${new Date(doc.uploadDate || doc.createdAt).toLocaleDateString()}</td>
            <td>
              <button class="btn-secondary" style="padding: 4px 10px; font-size: 0.75rem;" onclick="triggerDownloadDoc('${doc.ID}', '${doc.fileName}')">
                <i data-lucide="download" style="width:12px; height:12px;"></i> Download
              </button>
            </td>
          </tr>
        `;
      });
    }

    container.innerHTML = `
      <div class="grid-2">
        <!-- Upload Form Card -->
        <div class="glass-panel">
          <div class="panel-header">
            <h2>Upload Credentials</h2>
          </div>
          
          <div class="form-group">
            <label for="doc-type-select">Document Classification</label>
            <select id="doc-type-select" class="form-control">
              ${docTypesOptions}
            </select>
          </div>
          
          <div class="form-group">
            <label>Select File</label>
            <div class="upload-area" id="dropzone">
              <i data-lucide="upload-cloud"></i>
              <span>Drag & drop files or click to choose</span>
              <input type="file" id="file-uploader" style="display:none;" />
            </div>
            <div id="file-selected-name" style="margin-top:8px; font-size:0.8rem; color:var(--primary); font-weight:600;"></div>
          </div>
          
          <button class="btn-primary" id="doc-submit-btn" style="width:100%; justify-content:center;">
            <i data-lucide="shield-check"></i> Submit Document
          </button>
        </div>

        <!-- Documents Table Card -->
        <div class="glass-panel">
          <div class="panel-header">
            <h2>My Documents</h2>
          </div>
          <div class="premium-table-wrapper">
            <table class="premium-table">
              <thead>
                <tr>
                  <th>File Name</th>
                  <th>Type</th>
                  <th>Status</th>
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
      </div>
    `;
    
    lucide.createIcons();
    
    // File inputs wireframe
    const dropzone = document.getElementById('dropzone');
    const uploader = document.getElementById('file-uploader');
    const selectedName = document.getElementById('file-selected-name');
    const submitBtn = document.getElementById('doc-submit-btn');
    
    let activeFile = null;
    
    dropzone.addEventListener('click', () => uploader.click());
    
    uploader.addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        activeFile = e.target.files[0];
        selectedName.textContent = `Selected: ${activeFile.name} (${Math.round(activeFile.size / 1024)} KB)`;
      }
    });
    
    submitBtn.addEventListener('click', async () => {
      if (!activeFile) {
        showToast('Please select a file to upload first.', 'error');
        return;
      }
      
      const docTypeSelect = document.getElementById('doc-type-select');
      const docType = docTypeSelect.value;
      
      const loader = document.getElementById('loading-overlay');
      loader.style.opacity = '1';
      loader.style.pointerEvents = 'auto';
      
      try {
        // Read file content as base64 string
        const base64String = await toBase64(activeFile);
        
        // Remove data URL prefix (e.g. "data:application/pdf;base64,") if exists
        const cleanedBase64 = base64String.split(',')[1] || base64String;
        
        await apiCall('/document-service/Documents', {
          method: 'POST',
          body: {
            fileName: activeFile.name,
            fileType: activeFile.name.split('.').pop() || 'unknown',
            mimeType: activeFile.type || 'application/octet-stream',
            documentType_code: docType,
            content: cleanedBase64,
            employee_ID: state.candidateId,
            status: 'UnderReview',
            uploadDate: new Date().toISOString()
          }
        });
        
        showToast('Document uploaded successfully!', 'success');
        await loadView();
      } catch (err) {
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
    const data = await apiCall(`/document-service/downloadDocument(documentId=${documentId})`);
    
    // Convert base64 back to binary blob and download
    const byteCharacters = atob(data.content);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: data.mimeType || 'application/octet-stream' });
    
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(blob);
    link.download = fileName;
    link.click();
    showToast(`Downloaded ${fileName}`, 'success');
  } catch (err) {
    console.error(err);
  }
}

// 4. Candidate Asset Receipts
async function renderCandidateAssets(container) {
  try {
    const allocations = await apiCall(`/asset-service/EmployeeAssets(employeeId=${state.candidateId})`);
    
    let rowsHtml = '';
    if (allocations.length === 0) {
      rowsHtml = `<tr><td colspan="6" class="notif-empty">No hardware allocations provisioned yet.</td></tr>`;
    } else {
      allocations.forEach(alloc => {
        let statusBadge = 'low';
        if (alloc.status === 'Allocated') statusBadge = 'success';
        if (alloc.status === 'Reserved') statusBadge = 'medium';
        if (alloc.status === 'Returned') statusBadge = 'low';
        
        let actions = '';
        if (alloc.status === 'Reserved' || !alloc.receiptConfirmed) {
          actions = `
            <button class="btn-primary" style="padding: 4px 10px; font-size: 0.75rem;" onclick="triggerConfirmReceipt('${alloc.ID}')">
              <i data-lucide="check" style="width:12px; height:12px;"></i> Confirm Receipt
            </button>
          `;
        } else {
          actions = `<span style="color:var(--success); font-weight:600; font-size:0.8rem;">Confirmed <i data-lucide="check-circle" style="width:12px; height:12px; display:inline;"></i></span>`;
        }

        rowsHtml += `
          <tr>
            <td><strong>${alloc.asset?.model || 'Generic Device'}</strong></td>
            <td><span class="badge badge-low">${alloc.asset?.assetType_code || 'Hardware'}</span></td>
            <td><code>${alloc.asset?.serialNumber || 'N/A'}</code></td>
            <td><span class="badge badge-${statusBadge}">${alloc.status}</span></td>
            <td>${alloc.allocationDate || 'Pending'}</td>
            <td>${actions}</td>
          </tr>
        `;
      });
    }

    container.innerHTML = `
      <div class="glass-panel">
        <div class="panel-header">
          <h2>My Assigned Hardware</h2>
          <p style="color:var(--text-muted); font-size:0.8rem;">Confirm receipt once you have physical possession of the devices.</p>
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
    `;
    
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading assets</h2><p>${err.message}</p></div>`;
  }
}

// Receipt Confirmed Action
async function triggerConfirmReceipt(allocationId) {
  const comment = prompt('Enter confirmation comments (optional):');
  if (comment === null) return;
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    await apiCall('/asset-service/confirmAssetReceipt', {
      method: 'POST',
      body: { allocationId, comments: comment || 'Received in perfect shape.' }
    });
    showToast('Asset receipt confirmed. Welcome to your workspace!', 'success');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

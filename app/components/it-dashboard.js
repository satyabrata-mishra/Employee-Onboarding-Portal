/* ==========================================================================
   IT Dashboard Components
   ========================================================================== */

// 1. IT Dashboard View
async function renderITDashboard(container) {
  try {
    const stats = await apiCall('/dashboard-service/ITDashboard()');
    
    container.innerHTML = `
      <div class="grid-3">
        <!-- Stat Card 1 -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(99, 102, 241, 0.15)">
            <i data-lucide="archive"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.totalAssets}</span>
            <span class="stat-label">Total Assets</span>
          </div>
        </div>

        <!-- Stat Card 2 -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(16, 185, 129, 0.15); color: var(--success);">
            <i data-lucide="check-circle"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.availableAssets}</span>
            <span class="stat-label">Available Devices</span>
          </div>
        </div>

        <!-- Stat Card 3 -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(6, 182, 212, 0.15); color: var(--info);">
            <i data-lucide="laptop"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.allocatedAssets}</span>
            <span class="stat-label">Allocated Hardware</span>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <!-- Repair stats -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(245, 158, 11, 0.15); color: var(--warning);">
            <i data-lucide="tool"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.assetsUnderRepair}</span>
            <span class="stat-label">Devices In Repair</span>
          </div>
        </div>

        <!-- Allocation requests -->
        <div class="glass-panel stat-card" style="cursor:pointer;" onclick="state.currentPage='allocations'; loadView();">
          <div class="stat-icon" style="background-color: rgba(239, 68, 68, 0.15); color: var(--error);">
            <i data-lucide="truck"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.pendingAssetAllocations}</span>
            <span class="stat-label">Pending Provision Requests</span>
          </div>
        </div>
      </div>

      <div class="glass-panel">
        <div class="panel-header">
          <h2>Inventory Management Console</h2>
        </div>
        <p style="color:var(--text-muted); font-size:0.875rem; margin-bottom:20px;">
          As an IT Support Engineer, you can create new hardware profile models, allocate computers to incoming employees, log returns, or update hardware maintenance states.
        </p>
        <button class="btn-primary" onclick="state.currentPage='assets'; loadView();">
          <i data-lucide="laptop"></i> Open Hardware Inventory
        </button>
      </div>
    `;
    
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error</h2><p>${err.message}</p></div>`;
  }
}

// 2. Asset Inventory List View
async function renderITAssets(container) {
  try {
    const assets = await apiCall('/asset-service/Assets');
    
    let rowsHtml = '';
    assets.forEach(asset => {
      let statusBadge = 'low';
      if (asset.status === 'Available') statusBadge = 'success';
      if (asset.status === 'Allocated') statusBadge = 'low';
      if (asset.status === 'Reserved') statusBadge = 'medium';
      if (asset.status === 'Repair') statusBadge = 'medium';
      if (asset.status === 'Lost') statusBadge = 'high';
      
      let actions = '';
      if (asset.status !== 'Repair') {
        actions += `
          <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.7rem;" onclick="triggerMarkRepair('${asset.ID}')">
            Repair
          </button>
        `;
      }
      if (asset.status !== 'Lost') {
        actions += `
          <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.7rem; color:var(--error); border-color:rgba(239,68,68,0.2);" onclick="triggerMarkLost('${asset.ID}')">
            Lost
          </button>
        `;
      }

      rowsHtml += `
        <tr>
          <td><strong>${asset.model}</strong></td>
          <td><span class="badge badge-low">${asset.assetType_code}</span></td>
          <td><code>${asset.serialNumber}</code></td>
          <td><code>${asset.assetId}</code></td>
          <td><span class="badge badge-${statusBadge}">${asset.status}</span></td>
          <td><div style="display:flex; gap:6px;">${actions}</div></td>
        </tr>
      `;
    });

    container.innerHTML = `
      <div class="glass-panel">
        <div class="panel-header">
          <h2>Asset Inventory</h2>
          <button class="btn-primary" onclick="showCreateAssetModal()">
            <i data-lucide="plus"></i> Register New Asset
          </button>
        </div>
        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Model</th>
                <th>Category</th>
                <th>Serial Number</th>
                <th>Asset ID</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      </div>
      
      <!-- Create Asset Modal Overlay -->
      <div class="modal-overlay" id="asset-modal-overlay">
        <div class="modal">
          <div class="modal-header">
            <h3>Register Hardware Asset</h3>
            <button class="icon-btn" onclick="hideCreateAssetModal()"><i data-lucide="x"></i></button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label for="a-model">Hardware Model Name</label>
              <input type="text" id="a-model" class="form-control" placeholder="ThinkPad T14 Gen 4" required />
            </div>
            <div class="form-group">
              <label for="a-type">Asset Category Type</label>
              <select id="a-type" class="form-control">
                <option value="LAPTOP">Laptop Computer</option>
                <option value="MONITOR">External Monitor</option>
                <option value="ACCESS_CARD">Access Badge</option>
              </select>
            </div>
            <div class="form-group">
              <label for="a-serial">Serial Number</label>
              <input type="text" id="a-serial" class="form-control" placeholder="PF2X9B7A" required />
            </div>
            <div class="form-group">
              <label for="a-assetid">Asset Tag / Tag ID</label>
              <input type="text" id="a-assetid" class="form-control" placeholder="AST-LP05" required />
            </div>
            <div class="form-group">
              <label for="a-purchase">Purchase Date</label>
              <input type="date" id="a-purchase" class="form-control" required />
            </div>
            <div class="form-group">
              <label for="a-remarks">Remarks</label>
              <input type="text" id="a-remarks" class="form-control" placeholder="Initial configuration setup." />
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-secondary" onclick="hideCreateAssetModal()">Cancel</button>
            <button class="btn-primary" onclick="triggerCreateAsset()">Register Asset</button>
          </div>
        </div>
      </div>
    `;
    
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading assets</h2><p>${err.message}</p></div>`;
  }
}

// Modal Toggle Handlers
function showCreateAssetModal() {
  document.getElementById('asset-modal-overlay').classList.add('show');
  lucide.createIcons();
}
function hideCreateAssetModal() {
  document.getElementById('asset-modal-overlay').classList.remove('show');
}

// Create Asset Trigger
async function triggerCreateAsset() {
  const model = document.getElementById('a-model').value;
  const assetType_code = document.getElementById('a-type').value;
  const serialNumber = document.getElementById('a-serial').value;
  const assetId = document.getElementById('a-assetid').value;
  const purchaseDate = document.getElementById('a-purchase').value;
  const remarks = document.getElementById('a-remarks').value;
  
  if (!model || !serialNumber || !assetId || !purchaseDate) {
    alert('Please fill out all mandatory fields.');
    return;
  }
  
  hideCreateAssetModal();
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    await apiCall('/asset-service/Assets', {
      method: 'POST',
      body: {
        model,
        assetType_code,
        serialNumber,
        assetId,
        purchaseDate,
        remarks,
        status: 'Available'
      }
    });
    showToast('Asset successfully registered in inventory!', 'success');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Repair State Action
async function triggerMarkRepair(assetId) {
  const reason = prompt('Enter repair order remarks:');
  if (reason === null) return;
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    await apiCall('/asset-service/markAssetUnderRepair', {
      method: 'POST',
      body: { assetId, reason: reason || 'Hardware diagnostic run required.' }
    });
    showToast('Asset status set to Repair.', 'info');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Lost State Action
async function triggerMarkLost(assetId) {
  const reason = prompt('Enter incident details for the lost asset:');
  if (reason === null) return;
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    await apiCall('/asset-service/markAssetLost', {
      method: 'POST',
      body: { assetId, reason: reason || 'Noted missing during inventory check.' }
    });
    showToast('Asset marked as Lost.', 'error');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// 3. Asset Allocations & Requests View
async function renderITAllocations(container) {
  try {
    const allocations = await apiCall('/asset-service/AssetAllocations?$expand=employee,asset');
    
    // Fetch lists for allocation wizard
    const candidates = await apiCall('/employee-service/Employees?$filter=status eq \'Onboarding\'');
    const availableAssets = await apiCall('/asset-service/AvailableAssets()');
    
    let candidateOptions = '';
    candidates.forEach(c => {
      candidateOptions += `<option value="${c.ID}">${c.firstName} ${c.lastName} (${c.email})</option>`;
    });
    
    let assetOptions = '';
    availableAssets.forEach(a => {
      assetOptions += `<option value="${a.ID}">${a.model} - ${a.assetType_code} (${a.serialNumber})</option>`;
    });

    let rowsHtml = '';
    allocations.forEach(alloc => {
      let statusBadge = 'low';
      if (alloc.status === 'Allocated') statusBadge = 'success';
      if (alloc.status === 'Reserved') statusBadge = 'medium';
      if (alloc.status === 'Returned') statusBadge = 'low';
      
      let actionBtn = '';
      if (alloc.status !== 'Returned') {
        actionBtn = `
          <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.7rem; color:var(--error); border-color:rgba(239,68,68,0.2);" onclick="triggerReturnAsset('${alloc.ID}')">
            Return Device
          </button>
        `;
      } else {
        actionBtn = `<span style="color:var(--text-muted); font-size:0.75rem;">Returned</span>`;
      }

      rowsHtml += `
        <tr>
          <td><strong>${alloc.employee?.firstName || ''} ${alloc.employee?.lastName || 'Candidate'}</strong></td>
          <td><strong>${alloc.asset?.model || 'Device'}</strong></td>
          <td><code>${alloc.asset?.serialNumber || 'N/A'}</code></td>
          <td><span class="badge badge-${statusBadge}">${alloc.status}</span></td>
          <td>${alloc.receiptConfirmed ? '<span style="color:var(--success)">Confirmed ✔</span>' : '<span style="color:var(--text-muted)">Awaiting Handshake ⏳</span>'}</td>
          <td>${actionBtn}</td>
        </tr>
      `;
    });

    container.innerHTML = `
      <div class="grid-2">
        <!-- Allocation form -->
        <div class="glass-panel">
          <div class="panel-header">
            <h2>Hardware Allocation Wizard</h2>
          </div>
          
          <div class="form-group">
            <label for="alloc-employee">Onboarding Candidate</label>
            <select id="alloc-employee" class="form-control">
              ${candidateOptions || '<option disabled>No onboarding candidates found.</option>'}
            </select>
          </div>
          
          <div class="form-group">
            <label for="alloc-asset">Available Inventory Item</label>
            <select id="alloc-asset" class="form-control">
              ${assetOptions || '<option disabled>No available hardware in stock.</option>'}
            </select>
          </div>
          
          <div class="form-group">
            <label for="alloc-comments">Allocation Notes / Remarks</label>
            <input type="text" id="alloc-comments" class="form-control" placeholder="Configured developer baseline package." />
          </div>
          
          <div style="display:flex; gap:12px; margin-top:20px;">
            <button class="btn-primary" onclick="triggerAllocateAsset('allocate')" style="flex:1; justify-content:center;">
              <i data-lucide="check"></i> Allocate Device
            </button>
            <button class="btn-secondary" onclick="triggerAllocateAsset('reserve')" style="flex:1; justify-content:center;">
              <i data-lucide="bookmark"></i> Reserve Device
            </button>
          </div>
        </div>

        <!-- Allocation log table -->
        <div class="glass-panel">
          <div class="panel-header">
            <h2>Allocation Request History</h2>
          </div>
          <div class="premium-table-wrapper">
            <table class="premium-table">
              <thead>
                <tr>
                  <th>Assignee</th>
                  <th>Device Model</th>
                  <th>Serial Number</th>
                  <th>Status</th>
                  <th>Receipt</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    
    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading allocations</h2><p>${err.message}</p></div>`;
  }
}

// Allocate / Reserve action trigger
async function triggerAllocateAsset(actionType) {
  const employeeId = document.getElementById('alloc-employee').value;
  const assetId = document.getElementById('alloc-asset').value;
  const comments = document.getElementById('alloc-comments').value;
  
  if (!employeeId || !assetId) {
    alert('Please select both a candidate and an available device.');
    return;
  }
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  const endpoint = actionType === 'allocate' ? '/asset-service/allocateAsset' : '/asset-service/reserveAsset';
  
  try {
    await apiCall(endpoint, {
      method: 'POST',
      body: { employeeId, assetId, comments: comments || 'Provisioned baseline hardware package.' }
    });
    showToast(`Asset successfully ${actionType}d to candidate!`, 'success');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Return asset action trigger
async function triggerReturnAsset(allocationId) {
  const comment = prompt('Enter return remarks (optional):');
  if (comment === null) return;
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    await apiCall('/asset-service/returnAsset', {
      method: 'POST',
      body: {
        allocationId,
        returnDate: new Date().toISOString().slice(0, 10),
        comments: comment || 'Returned to central inventory.'
      }
    });
    showToast('Asset returned to central inventory.', 'info');
    await loadView();
  } catch (err) {
    console.error(err);
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

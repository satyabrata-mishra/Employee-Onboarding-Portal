/* ==========================================================================
   IT Dashboard Components
   ========================================================================== */

// 1. IT Dashboard View
async function renderITDashboard(container) {
  container.innerHTML = renderDashboardSkeleton();
  
  try {
    const [stats, notifications] = await Promise.all([
      apiCall('/dashboard-service/ITDashboard()'),
      apiCall('/notification-service/MyNotifications()')
    ]);
    
    const greeting = getGreeting();
    const itName = state.userProfile?.name || 'IT Support Engineer';
    
    container.innerHTML = `
      <!-- Greeting Banner -->
      <div class="greeting-banner">
        <div>
          <h1>${greeting}, ${itName}!</h1>
          <p>IT Operations Hub. Manage corporate hardware catalogs, provision systems for new candidates, and track active allocations.</p>
        </div>
        <div style="font-size: 2.5rem;">⚙️</div>
      </div>

      <!-- Quick Actions Grid Section -->
      <div class="glass-panel" style="margin-bottom: 24px;">
        <div class="panel-header" style="margin-bottom: 16px;">
          <h2><i data-lucide="zap" style="display:inline; margin-right:8px; width: 18px; height: 18px; color: var(--primary);"></i> IT Support Shortcuts</h2>
        </div>
        <div class="quick-actions-grid">
          <div class="quick-action-btn" onclick="state.currentPage='allocations'; loadView();">
            <i data-lucide="truck"></i>
            <span>Allocate Assets</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='allocations'; loadView();">
            <i data-lucide="file-check"></i>
            <span>Review Requests</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='assets'; loadView();">
            <i data-lucide="laptop"></i>
            <span>Inventory</span>
          </div>
          <div class="quick-action-btn" onclick="state.currentPage='assets'; loadView();">
            <i data-lucide="shield-check"></i>
            <span>Assigned Assets</span>
          </div>
        </div>
      </div>

      <!-- Statistics Grid -->
      <div class="grid-5" style="margin-bottom: 24px;">
        <!-- Stat Card 1 -->
        <div class="glass-panel stat-card" onclick="state.currentPage='assets'; loadView();" style="cursor:pointer; padding: 14px;">
          <div class="stat-icon" style="background-color: rgba(99, 102, 241, 0.15); width: 34px; height: 34px; min-width: 34px;">
            <i data-lucide="archive" style="width: 16px; height: 16px;"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num" style="font-size:1.3rem;">${stats.totalAssets}</span>
            <span class="stat-label" style="font-size:0.7rem;">Total Assets</span>
          </div>
        </div>

        <!-- Stat Card 2 -->
        <div class="glass-panel stat-card" onclick="state.currentPage='assets'; loadView();" style="cursor:pointer; padding: 14px;">
          <div class="stat-icon" style="background-color: rgba(16, 185, 129, 0.15); color: var(--success); width: 34px; height: 34px; min-width: 34px;">
            <i data-lucide="check-circle" style="width: 16px; height: 16px;"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num" style="font-size:1.3rem;">${stats.availableAssets}</span>
            <span class="stat-label" style="font-size:0.7rem;">Available Devices</span>
          </div>
        </div>

        <!-- Stat Card 3 -->
        <div class="glass-panel stat-card" onclick="state.currentPage='assets'; loadView();" style="cursor:pointer; padding: 14px;">
          <div class="stat-icon" style="background-color: rgba(6, 182, 212, 0.15); color: var(--info); width: 34px; height: 34px; min-width: 34px;">
            <i data-lucide="laptop" style="width: 16px; height: 16px;"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num" style="font-size:1.3rem;">${stats.allocatedAssets}</span>
            <span class="stat-label" style="font-size:0.7rem;">Allocated Hardware</span>
          </div>
        </div>

        <!-- Repair stats -->
        <div class="glass-panel stat-card" onclick="state.currentPage='assets'; loadView();" style="cursor:pointer; padding: 14px;">
          <div class="stat-icon" style="background-color: rgba(245, 158, 11, 0.15); color: var(--warning); width: 34px; height: 34px; min-width: 34px;">
            <i data-lucide="tool" style="width: 16px; height: 16px;"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num" style="font-size:1.3rem;">${stats.assetsUnderRepair}</span>
            <span class="stat-label" style="font-size:0.7rem;">Devices In Repair</span>
          </div>
        </div>

        <!-- Allocation requests -->
        <div class="glass-panel stat-card" style="cursor:pointer; padding: 14px;" onclick="state.currentPage='allocations'; loadView();">
          <div class="stat-icon" style="background-color: rgba(239, 68, 68, 0.15); color: var(--error); width: 34px; height: 34px; min-width: 34px;">
            <i data-lucide="truck" style="width: 16px; height: 16px;"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num" style="font-size:1.3rem;">${stats.pendingAssetAllocations}</span>
            <span class="stat-label" style="font-size:0.7rem;">Pending Requests</span>
          </div>
        </div>
      </div>

      <!-- Dashboard Layout Grid -->
      <div class="dashboard-grid-layout">
        
        <!-- Left: IT Console Overview -->
        <div class="glass-panel" style="padding: 24px;">
          <div class="panel-header" style="border-bottom: var(--glass-border); padding-bottom: 12px; margin-bottom: 16px;">
            <h2>Inventory Management</h2>
          </div>
          <p style="color:var(--text-muted); font-size:0.875rem; margin-bottom: 20px; line-height: 1.5;">
            As an IT Support Engineer, you can create new hardware profile models, allocate computer systems to incoming employees, confirm returns, or update active hardware maintenance records.
          </p>
          <div style="display:flex; gap:12px;">
            <button class="btn-primary" onclick="state.currentPage='allocations'; loadView();">
              <i data-lucide="truck"></i> Manage Hardware Requests
            </button>
            <button class="btn-primary" style="background:var(--bg-hover); color:var(--text-main); border:var(--glass-border);" onclick="state.currentPage='assets'; loadView();">
              <i data-lucide="laptop"></i> Open Hardware Inventory
            </button>
          </div>
        </div>

        <!-- Right: Alerts, Timeline, Announcements -->
        <div style="display:flex; flex-direction:column; gap:24px;">
          ${renderActivityTimeline(notifications)}
          ${renderNotificationsPanel(notifications)}
          ${renderAnnouncementSection('it')}
        </div>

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
    
    // Dynamic categories list
    const categories = [...new Set(assets.map(a => a.assetType_code).filter(Boolean))].sort();
    let catOptions = `<option value="">— All Categories —</option>`;
    categories.forEach(cat => {
      catOptions += `<option value="${cat}">${cat}</option>`;
    });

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
        <tr data-model="${asset.model || ''}" data-category="${asset.assetType_code || ''}" data-serial="${asset.serialNumber || ''}" data-asset-id="${asset.assetId || ''}" data-status="${asset.status || ''}">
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
        <div class="panel-header" style="margin-bottom:12px;">
          <h2>Asset Inventory <span id="asset-count-badge" style="font-size: 0.8rem; font-weight: 500; color: var(--text-muted); margin-left: 8px;">(Showing ${assets.length} of ${assets.length})</span></h2>
          <button class="btn-primary" onclick="showCreateAssetModal()">
            <i data-lucide="plus"></i> Register New Asset
          </button>
        </div>

        <!-- Sleek Search & Filters Bar -->
        <div style="display:flex; gap:12px; margin-bottom:20px; flex-wrap:wrap; background:rgba(255,255,255,0.02); padding:12px; border-radius:8px; border:1px solid rgba(255,255,255,0.05);">
          <div style="flex:2; min-width:240px; display:flex; align-items:center; background:rgba(255,255,255,0.05); padding:0 12px; border-radius:6px; border:1px solid rgba(255,255,255,0.08);">
            <i data-lucide="search" style="width:16px; height:16px; color:var(--text-muted); margin-right:8px;"></i>
            <input type="text" id="asset-search" placeholder="Search by model, serial, or asset ID..." style="background:transparent; border:none; color:var(--text-main); width:100%; height:36px; outline:none; font-size:0.875rem;" oninput="applyAssetFilters()" />
          </div>
          <select id="asset-filter-category" class="form-control" style="flex:1; min-width:150px; height:38px; background:var(--bg-input); border-color:var(--glass-border); color:var(--text-main);" onchange="applyAssetFilters()">
            ${catOptions}
          </select>
          <select id="asset-filter-status" class="form-control" style="flex:1; min-width:120px; height:38px; background:var(--bg-input); border-color:var(--glass-border); color:var(--text-main);" onchange="applyAssetFilters()">
            <option value="">— All Statuses —</option>
            <option value="Available">Available</option>
            <option value="Allocated">Allocated</option>
            <option value="Reserved">Reserved</option>
            <option value="Repair">Repair</option>
            <option value="Lost">Lost</option>
          </select>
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
            <tbody id="asset-inventory-table-body">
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
                <option value="SIM">SIM Card</option>
                <option value="MOBILE">Mobile Phone</option>
                <option value="KEYBOARD">Keyboard</option>
                <option value="MOUSE">Mouse</option>
                <option value="HEADSET">Headset</option>
                <option value="DOCK">Docking Station</option>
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

// Client-Side In-Memory Filters for Asset Inventory
function applyAssetFilters() {
  const query = (document.getElementById('asset-search')?.value || '').toLowerCase().trim();
  const category = document.getElementById('asset-filter-category')?.value || '';
  const status = document.getElementById('asset-filter-status')?.value || '';

  const tbody = document.getElementById('asset-inventory-table-body');
  if (!tbody) return;

  const rows = tbody.querySelectorAll('tr');
  let visibleCount = 0;
  rows.forEach(row => {
    const model = (row.getAttribute('data-model') || '').toLowerCase();
    const cat = row.getAttribute('data-category') || '';
    const serial = (row.getAttribute('data-serial') || '').toLowerCase();
    const assetId = (row.getAttribute('data-asset-id') || '').toLowerCase();
    const stat = row.getAttribute('data-status') || '';

    const matchesQuery = !query || model.includes(query) || serial.includes(query) || assetId.includes(query);
    const matchesCategory = !category || cat === category;
    const matchesStatus = !status || stat === status;

    if (matchesQuery && matchesCategory && matchesStatus) {
      row.style.display = '';
      visibleCount++;
    } else {
      row.style.display = 'none';
    }
  });

  const badge = document.getElementById('asset-count-badge');
  if (badge) {
    badge.textContent = `(Showing ${visibleCount} of ${rows.length})`;
  }
}

// Bind to window for HTML accessibility
window.applyAssetFilters = applyAssetFilters;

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
    const [requests, allocations, availableAssets] = await Promise.all([
      apiCall('/asset-service/AssetRequests?$expand=employee,requestedBy,items($expand=assetType)&$orderby=requestDate desc'),
      apiCall('/asset-service/AssetAllocations?$expand=employee,asset($expand=assetType)&$orderby=allocationDate desc'),
      apiCall('/asset-service/AvailableAssets()')
    ]);

    // Save available assets globally to filter during allocation
    window.itAvailableAssets = availableAssets;

    // --- Build Asset Requests HTML ---
    let requestRowsHtml = '';
    if (requests.length === 0) {
      requestRowsHtml = `<tr><td colspan="6" class="notif-empty">No asset requests found.</td></tr>`;
    } else {
      requests.forEach(req => {
        let badge = 'low';
        if (req.status === 'Active' || req.status === 'Fully Allocated') badge = 'success';
        else if (req.status === 'Rejected' || req.status === 'Cancelled') badge = 'high';
        else if (req.status === 'Submitted' || req.status === 'Pending IT Review' || req.status === 'Partially Allocated') badge = 'medium';

        const reqDate = req.requestDate ? new Date(req.requestDate).toLocaleDateString() : 'N/A';
        const reqItems = req.items || [];
        const itemsListStr = reqItems.map(i => `${i.assetType?.name || i.assetType_code} (Qty: ${i.quantity}) [${i.status}]`).join(', ');

        requestRowsHtml += `
          <tr style="cursor:pointer;" onclick="toggleITRequestDetail('${req.ID}')">
            <td><strong>${req.employee?.firstName || ''} ${req.employee?.lastName || 'Candidate'}</strong></td>
            <td>${req.requestedBy?.firstName || ''} ${req.requestedBy?.lastName || 'Manager'}</td>
            <td>${reqDate}</td>
            <td><span class="badge badge-${badge}">${req.status}</span></td>
            <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${req.justification || ''}">${req.justification || '—'}</td>
            <td>
              <button class="btn-secondary" style="padding:3px 8px;font-size:0.7rem;" onclick="event.stopPropagation(); toggleITRequestDetail('${req.ID}')">
                <i data-lucide="eye" style="width:11px;height:11px;display:inline;"></i> Review Items
              </button>
            </td>
          </tr>
          <tr id="it-details-row-${req.ID}" style="display:none; background:var(--panel-bg-subtle);">
            <td colspan="6" style="padding: 16px; border-left: 3px solid var(--primary);">
              <div style="display:flex; flex-direction:column; gap:10px;">
                <h4 style="margin:0;font-size:0.85rem;color:var(--text-main);">Requested Items Breakdown:</h4>
                <div class="premium-table-wrapper" style="margin-top:8px; border:none;">
                  <table class="premium-nested-table" style="margin:0;">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Qty</th>
                        <th>Status</th>
                        <th>IT Remarks / Comments</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${reqItems.map(i => {
                        let itemActions = '';
                        if (i.status === 'Pending') {
                          itemActions = `
                            <button class="btn-primary" style="padding:3px 6px; font-size:0.7rem; background:var(--success);" onclick="event.stopPropagation(); triggerReviewItem('${i.ID}', 'Approved')">Approve</button>
                            <button class="btn-primary" style="padding:3px 6px; font-size:0.7rem; background:var(--error);" onclick="event.stopPropagation(); triggerReviewItem('${i.ID}', 'Rejected')">Reject</button>
                          `;
                        } else if (i.status === 'Approved') {
                          itemActions = `
                            <button class="btn-primary" style="padding:3px 6px; font-size:0.7rem;" onclick="event.stopPropagation(); showAllocateModal('${i.ID}', '${i.assetType_code}')">
                              <i data-lucide="plus-circle" style="width:11px;height:11px;display:inline;"></i> Allocate Serial
                            </button>
                          `;
                        } else {
                          itemActions = `<span style="font-size:0.75rem; color:var(--text-muted);">${i.status}</span>`;
                        }

                        return `
                          <tr>
                            <td><strong>${i.assetType?.name || i.assetType_code}</strong></td>
                            <td>${i.quantity}</td>
                            <td><span class="badge badge-${i.status === 'Approved' || i.status === 'Confirmed' || i.status === 'Allocated' ? 'success' : (i.status === 'Rejected' ? 'high' : 'medium')}">${i.status}</span></td>
                            <td>${i.remarks || '—'}</td>
                            <td><div style="display:flex;gap:4px;">${itemActions}</div></td>
                          </tr>
                        `;
                      }).join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            </td>
          </tr>
        `;
      });
    }

    // --- Build Asset Allocations HTML ---
    let allocationRowsHtml = '';
    if (allocations.length === 0) {
      allocationRowsHtml = `<tr><td colspan="7" class="notif-empty">No device allocations logged yet.</td></tr>`;
    } else {
      allocations.forEach(alloc => {
        let statusBadge = 'low';
        if (alloc.status === 'Active' || alloc.status === 'Allocated') statusBadge = 'success';
        else if (alloc.status === 'Reserved') statusBadge = 'medium';
        else if (alloc.status === 'Handed Over') statusBadge = 'medium';
        else if (alloc.status === 'IssueReported') statusBadge = 'high';
        else if (alloc.status === 'Returned') statusBadge = 'low';

        let handshake = '';
        if (alloc.receiptConfirmed) {
          handshake = `<span style="color:var(--success); font-weight:600;">✔ Confirmed</span>`;
        } else {
          handshake = `<span style="color:var(--text-muted); font-size:0.75rem;">⏳ ${alloc.status}</span>`;
        }

        let actionBtn = '';
        if (alloc.status === 'Reserved') {
          actionBtn = `
            <button class="btn-primary" style="padding: 4px 8px; font-size: 0.7rem; background:var(--warning); color:var(--text-inverse); border:none;" onclick="triggerHandOverAsset('${alloc.ID}')">
              Mark Handed Over
            </button>
          `;
        } else if (alloc.status !== 'Returned') {
          actionBtn = `
            <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.7rem; color:var(--error); border-color:rgba(239,68,68,0.2);" onclick="triggerReturnAsset('${alloc.ID}')">
              Return Device
            </button>
          `;
        } else {
          actionBtn = `<span style="color:var(--text-muted); font-size:0.75rem;">Returned</span>`;
        }

        allocationRowsHtml += `
          <tr>
            <td><strong>${alloc.employee?.firstName || ''} ${alloc.employee?.lastName || 'Candidate'}</strong></td>
            <td><strong>${alloc.asset?.model || 'Device'}</strong></td>
            <td><span class="badge badge-low">${alloc.asset?.assetType?.name || alloc.asset?.assetType_code}</span></td>
            <td><code>${alloc.asset?.serialNumber || 'N/A'}</code></td>
            <td><span class="badge badge-${statusBadge}">${alloc.status === 'IssueReported' ? 'Issue Reported' : alloc.status}</span></td>
            <td>${handshake}</td>
            <td>${actionBtn}</td>
          </tr>
        `;
      });
    }

    container.innerHTML = `
      <!-- Asset Requests Section -->
      <div class="glass-panel" style="margin-bottom:24px;">
        <div class="panel-header">
          <h2>Pending Team Hardware Requests</h2>
        </div>
        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Candidate</th>
                <th>Requested By</th>
                <th>Request Date</th>
                <th>Request Status</th>
                <th>Justification</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${requestRowsHtml}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Current Allocations Section -->
      <div class="glass-panel">
        <div class="panel-header" style="display:flex; justify-content:space-between; align-items:center;">
          <h2>Inventory Allocation Ledger</h2>
          <button class="btn-primary" onclick="state.currentPage='assets'; loadView();">
            <i data-lucide="laptop"></i> View Physical Inventory
          </button>
        </div>
        <div class="premium-table-wrapper">
          <table class="premium-table">
            <thead>
              <tr>
                <th>Assignee</th>
                <th>Model</th>
                <th>Category</th>
                <th>Serial Number</th>
                <th>Status</th>
                <th>Receipt Handshake</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${allocationRowsHtml}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Allocate Specific Serial Modal -->
      <div class="modal-overlay" id="allocate-serial-modal-overlay">
        <div class="modal" style="max-width:440px;">
          <div class="modal-header">
            <h3><i data-lucide="shield-check" style="display:inline; vertical-align:middle; margin-right:6px;"></i>Allocate Inventory Item</h3>
            <button class="icon-btn" onclick="hideAllocateModal()"><i data-lucide="x"></i></button>
          </div>
          <div class="modal-body" style="display:flex; flex-direction:column; gap:16px;">
            <input type="hidden" id="alloc-wizard-item-id" />
            
            <div class="form-group">
              <label for="alloc-wizard-asset">Select Hardware from Available Inventory *</label>
              <select id="alloc-wizard-asset" class="form-control" required>
                <!-- Dynamically populated based on category -->
              </select>
            </div>

            <div class="form-group">
              <label for="alloc-wizard-return">Expected Return Date (Optional)</label>
              <input type="date" id="alloc-wizard-return" class="form-control" />
            </div>

            <div class="form-group">
              <label for="alloc-wizard-remarks">Internal Allocation Notes</label>
              <input type="text" id="alloc-wizard-remarks" class="form-control" placeholder="Configured developer baseline profile." />
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-secondary" onclick="hideAllocateModal()">Cancel</button>
            <button class="btn-primary" onclick="triggerSubmitAllocation()">Confirm Allocation</button>
          </div>
        </div>
      </div>
    `;

    lucide.createIcons();

  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading requests</h2><p>${err.message}</p></div>`;
  }
}

function toggleITRequestDetail(reqId) {
  const row = document.getElementById(`it-details-row-${reqId}`);
  if (row) {
    row.style.display = row.style.display === 'none' ? 'table-row' : 'none';
  }
}

async function triggerReviewItem(itemId, status) {
  let comments = '';
  if (status === 'Rejected') {
    comments = prompt('Enter a mandatory rejection reason:');
    if (comments === null) return;
    if (!comments.trim()) {
      showToast('Rejection reason is mandatory.', 'warning');
      return;
    }
  } else {
    comments = prompt('Enter approval comments (optional):') || 'Approved by IT.';
  }

  const loader = document.getElementById('loading-overlay');
  if (loader) {
    loader.style.opacity = '1';
    loader.style.pointerEvents = 'auto';
  }

  try {
    await apiCall('/asset-service/reviewRequestItem', {
      method: 'POST',
      body: { itemId, status, comments }
    });

    showToast(`Request item has been successfully ${status.toLowerCase()}!`, 'success');
    await loadView();
  } catch (err) {
    showToast('Failed to review request item: ' + err.message, 'error');
    console.error(err);
  } finally {
    if (loader) {
      loader.style.opacity = '0';
      loader.style.pointerEvents = 'none';
    }
  }
}

function showAllocateModal(itemId, categoryCode) {
  const modal = document.getElementById('allocate-serial-modal-overlay');
  const select = document.getElementById('alloc-wizard-asset');
  
  if (!modal || !select) return;

  // Filter available assets globally loaded
  const matchingAssets = (window.itAvailableAssets || []).filter(a => a.assetType_code === categoryCode);

  let options = '';
  if (matchingAssets.length === 0) {
    options = `<option value="" disabled>No available items in category "${categoryCode}" in stock.</option>`;
  } else {
    options = `<option value="">— Select Available Item —</option>`;
    matchingAssets.forEach(a => {
      options += `<option value="${a.ID}">${a.model} (${a.serialNumber}) [Tag: ${a.assetId}]</option>`;
    });
  }

  select.innerHTML = options;
  document.getElementById('alloc-wizard-item-id').value = itemId;
  modal.classList.add('show');
}

function hideAllocateModal() {
  const modal = document.getElementById('allocate-serial-modal-overlay');
  if (modal) modal.classList.remove('show');
}

async function triggerSubmitAllocation() {
  const itemId = document.getElementById('alloc-wizard-item-id').value;
  const assetId = document.getElementById('alloc-wizard-asset').value;
  const returnDate = document.getElementById('alloc-wizard-return').value;
  const remarks = document.getElementById('alloc-wizard-remarks').value;

  if (!assetId) {
    showToast('Please select a specific inventory hardware device.', 'error');
    return;
  }

  const loader = document.getElementById('loading-overlay');
  if (loader) {
    loader.style.opacity = '1';
    loader.style.pointerEvents = 'auto';
  }
  hideAllocateModal();

  try {
    await apiCall('/asset-service/allocateRequestedAsset', {
      method: 'POST',
      body: {
        itemId,
        assetId,
        expectedReturnDate: returnDate || null,
        remarks: remarks || 'Provisioned baseline profile.'
      }
    });

    showToast('Asset allocated successfully from inventory.', 'success');
    await loadView();
  } catch (err) {
    showToast('Failed to allocate asset: ' + err.message, 'error');
    console.error(err);
  } finally {
    if (loader) {
      loader.style.opacity = '0';
      loader.style.pointerEvents = 'none';
    }
  }
}

async function triggerHandOverAsset(allocationId) {
  const loader = document.getElementById('loading-overlay');
  if (loader) {
    loader.style.opacity = '1';
    loader.style.pointerEvents = 'auto';
  }

  try {
    await apiCall('/asset-service/handOverAsset', {
      method: 'POST',
      body: { allocationId }
    });

    showToast('Asset marked as handed over. Employee notified.', 'success');
    await loadView();
  } catch (err) {
    showToast('Failed to complete handover: ' + err.message, 'error');
    console.error(err);
  } finally {
    if (loader) {
      loader.style.opacity = '0';
      loader.style.pointerEvents = 'none';
    }
  }
}

// Return asset action trigger
async function triggerReturnAsset(allocationId) {
  const comment = prompt('Enter return remarks (optional):');
  if (comment === null) return;
  
  const loader = document.getElementById('loading-overlay');
  if (loader) {
    loader.style.opacity = '1';
    loader.style.pointerEvents = 'auto';
  }
  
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
    if (loader) {
      loader.style.opacity = '0';
      loader.style.pointerEvents = 'none';
    }
  }
}

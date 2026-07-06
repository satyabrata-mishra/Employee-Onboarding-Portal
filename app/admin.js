/* ==========================================================================
   Admin Portal Controller
   ========================================================================== */

const state = {
  theme: localStorage.getItem('onboard_theme') || 'dark',
  employees: [],
  departments: [],
  designations: [],
  locations: [],
  currentEditId: null
};

// API Base URL
const API_BASE = '/admin-service';

document.addEventListener('DOMContentLoaded', () => {
  setupTheme();
  setupEventListeners();
  loadMetadataAndEmployees();
});

// Theme Management
function setupTheme() {
  const body = document.documentElement;
  const toggleBtn = document.getElementById('theme-toggle-btn');
  
  body.setAttribute('data-theme', state.theme);
  
  toggleBtn.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    body.setAttribute('data-theme', state.theme);
    localStorage.setItem('onboard_theme', state.theme);
  });
}

// Register DOM Event Listeners
function setupEventListeners() {
  document.getElementById('btn-add-employee').addEventListener('click', () => {
    showEmployeeModal(null);
  });
  
  document.getElementById('search-input').addEventListener('input', applyFilters);
  document.getElementById('filter-dept').addEventListener('change', applyFilters);
  document.getElementById('filter-role').addEventListener('change', applyFilters);
  document.getElementById('filter-status').addEventListener('change', applyFilters);
}

// Show/Hide Loader Utility
function showLoader(show = true) {
  const loader = document.getElementById('loading-overlay');
  if (show) {
    loader.style.opacity = '1';
    loader.style.pointerEvents = 'auto';
  } else {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Toast Notifications System
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  let icon = 'info';
  if (type === 'success') icon = 'check-circle';
  if (type === 'error') icon = 'alert-triangle';
  
  toast.innerHTML = `
    <i data-lucide="${icon}"></i>
    <span>${message}</span>
  `;
  
  container.appendChild(toast);
  lucide.createIcons();
  
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// Fetch OData endpoints
async function apiCall(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const config = {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...options.headers
    }
  };
  
  if (config.body && typeof config.body === 'object') {
    config.body = JSON.stringify(config.body);
  }
  
  try {
    const response = await fetch(url, config);
    if (response.status === 204) return null; // No Content
    
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error?.message || response.statusText || 'API Call failed');
    }
    return data.value !== undefined ? data.value : data;
  } catch (err) {
    console.error(`API Error [${endpoint}]:`, err);
    showToast(err.message, 'error');
    throw err;
  }
}

// Load metadata and populate lists
async function loadMetadataAndEmployees() {
  showLoader(true);
  try {
    // 1. Fetch metadata in parallel
    const [depts, desigs, locs, emps] = await Promise.all([
      apiCall('/Departments'),
      apiCall('/Designations'),
      apiCall('/Locations'),
      apiCall('/Employees')
    ]);
    
    state.departments = depts || [];
    state.designations = desigs || [];
    state.locations = locs || [];
    state.employees = emps || [];
    
    // 2. Populate Dropdowns
    populateDropdowns();
    
    // 3. Render list
    renderEmployeeTable(state.employees);
    
  } catch (err) {
    console.error('Failed to load portal data:', err);
  } finally {
    showLoader(false);
  }
}

// Populate dropdown elements
function populateDropdowns() {
  const filterDept = document.getElementById('filter-dept');
  const empDept = document.getElementById('emp-dept');
  const empDesig = document.getElementById('emp-designation');
  const empLoc = document.getElementById('emp-location');
  
  // Clear lists
  filterDept.innerHTML = '<option value="">All Departments</option>';
  empDept.innerHTML = '<option value="">None</option>';
  empDesig.innerHTML = '<option value="">None</option>';
  empLoc.innerHTML = '<option value="">None</option>';
  
  state.departments.forEach(dept => {
    const opt = `<option value="${dept.ID}">${dept.name}</option>`;
    filterDept.innerHTML += opt;
    empDept.innerHTML += opt;
  });
  
  state.designations.forEach(desig => {
    empDesig.innerHTML += `<option value="${desig.code}">${desig.name} (${desig.level})</option>`;
  });
  
  state.locations.forEach(loc => {
    empLoc.innerHTML += `<option value="${loc.code}">${loc.name} - ${loc.city}</option>`;
  });
}

// Render the employee table rows
function renderEmployeeTable(list) {
  const tbody = document.getElementById('employees-list-body');
  tbody.innerHTML = '';
  
  if (list.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; padding: 40px; color: var(--text-muted);">
          <div style="display: flex; flex-direction: column; align-items: center; gap: 12px;">
            <i data-lucide="users-2" style="width: 48px; height: 48px;"></i>
            <span>No employees found matching the filters.</span>
          </div>
        </td>
      </tr>
    `;
    lucide.createIcons();
    return;
  }
  
  list.forEach(emp => {
    const deptName = state.departments.find(d => d.ID === emp.department_ID)?.name || 'None';
    
    // Status Badge styling
    let statusClass = 'medium';
    if (emp.status === 'Active') statusClass = 'success';
    if (emp.status === 'Inactive') statusClass = 'high';
    if (emp.status === 'Onboarding') statusClass = 'low';
    
    // Password display logic based on isFirstLogin flag
    let passwordCellHtml = '';
    if (emp.isFirstLogin === true || emp.isFirstLogin === 1 || emp.isFirstLogin === 'true') {
      const defaultPassword = `${emp.employeeId}@${emp.lastName}`;
      passwordCellHtml = `
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="password-text" style="font-family: monospace; font-size: 0.85rem;" data-password="${defaultPassword}">••••••••</span>
          <button class="icon-btn" onclick="togglePasswordView(this)" style="padding: 4px;" title="View Default Password">
            <i data-lucide="eye" style="width: 14px; height: 14px;"></i>
          </button>
        </div>
      `;
    } else {
      passwordCellHtml = `
        <span style="color: var(--success); font-size: 0.8rem; font-weight: 500; display: inline-flex; align-items: center; gap: 4px;">
          <i data-lucide="shield-check" style="width: 14px; height: 14px; stroke: var(--success);"></i> Changed
        </span>
      `;
    }
    
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <div style="display: flex; align-items: center; gap: 12px;">
          <div class="avatar" style="background-color: var(--primary-glow); color: var(--primary); font-weight: bold; width: 36px; height: 36px;">
            ${(emp.firstName || 'E')[0]}
          </div>
          <div>
            <div style="font-weight: 600; color: var(--text-main);">${emp.firstName} ${emp.lastName}</div>
            <span style="font-size: 0.75rem; color: var(--text-muted);">${emp.userId || 'No User ID'}</span>
          </div>
        </div>
      </td>
      <td><code>${emp.employeeId}</code></td>
      <td>${emp.email}</td>
      <td><span class="user-role-badge">${emp.role}</span></td>
      <td>${deptName}</td>
      <td>${passwordCellHtml}</td>
      <td><span class="badge badge-${statusClass}">${emp.status}</span></td>
      <td style="text-align: right;">
        <div style="display: inline-flex; gap: 8px;">
          <button class="icon-btn" onclick="viewEmployeeDetails('${emp.ID}')" title="View Details">
            <i data-lucide="eye"></i>
          </button>
          <button class="icon-btn" onclick="editEmployee('${emp.ID}')" title="Edit Employee">
            <i data-lucide="edit-3"></i>
          </button>
          <button class="icon-btn icon-btn-danger" onclick="deleteEmployee('${emp.ID}')" title="Delete Employee">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
  
  lucide.createIcons();
}

// In-memory Filter logic
function applyFilters() {
  const query = document.getElementById('search-input').value.toLowerCase().trim();
  const deptId = document.getElementById('filter-dept').value;
  const role = document.getElementById('filter-role').value;
  const status = document.getElementById('filter-status').value;
  
  const filtered = state.employees.filter(emp => {
    // Search filter
    const matchesSearch = !query || 
      (emp.firstName || '').toLowerCase().includes(query) ||
      (emp.lastName || '').toLowerCase().includes(query) ||
      (emp.employeeId || '').toLowerCase().includes(query) ||
      (emp.email || '').toLowerCase().includes(query);
      
    // Dropdown filters
    const matchesDept = !deptId || emp.department_ID === deptId;
    const matchesRole = !role || emp.role === role;
    const matchesStatus = !status || emp.status === status;
    
    return matchesSearch && matchesDept && matchesRole && matchesStatus;
  });
  
  renderEmployeeTable(filtered);
}

// Show modal
function showEmployeeModal(id = null) {
  state.currentEditId = id;
  const modal = document.getElementById('employee-modal-overlay');
  const title = document.getElementById('modal-title');
  const form = document.getElementById('employee-form');
  
  form.reset();
  document.getElementById('emp-id').value = id || '';
  
  const fieldsToLock = [
    'emp-first-name',
    'emp-last-name',
    'emp-joining-date',
    'emp-role',
    'emp-dept',
    'emp-designation',
    'emp-location'
  ];
  
  if (id) {
    title.textContent = 'Edit Employee Profile';
    
    // Find employee
    const emp = state.employees.find(e => e.ID === id);
    if (emp) {
      document.getElementById('emp-first-name').value = emp.firstName || '';
      document.getElementById('emp-last-name').value = emp.lastName || '';
      document.getElementById('emp-email').value = emp.email || '';
      document.getElementById('emp-phone').value = emp.phone || '';
      document.getElementById('emp-joining-date').value = emp.dateOfJoining || '';
      document.getElementById('emp-status').value = emp.status || 'Active';
      document.getElementById('emp-role').value = emp.role || 'Candidate';
      document.getElementById('emp-dept').value = emp.department_ID || '';
      document.getElementById('emp-designation').value = emp.designation_code || '';
      document.getElementById('emp-location').value = emp.location_code || '';
    }
    
    // Disable permanent fields when editing
    fieldsToLock.forEach(fieldId => {
      document.getElementById(fieldId).disabled = true;
    });
  } else {
    title.textContent = 'Add New Employee';
    
    // Re-enable all fields for creation
    fieldsToLock.forEach(fieldId => {
      document.getElementById(fieldId).disabled = false;
    });
  }
  
  modal.classList.add('show');
  lucide.createIcons();
}

// Hide modal
function hideEmployeeModal() {
  const modal = document.getElementById('employee-modal-overlay');
  modal.classList.remove('show');
}

// Save (Create/Update) Employee
async function saveEmployee(e) {
  e.preventDefault();
  
  const id = document.getElementById('emp-id').value;
  const firstName = document.getElementById('emp-first-name').value.trim();
  const lastName = document.getElementById('emp-last-name').value.trim();
  const email = document.getElementById('emp-email').value.trim();
  const phone = document.getElementById('emp-phone').value.trim();
  const dateOfJoining = document.getElementById('emp-joining-date').value;
  const status = document.getElementById('emp-status').value;
  const role = document.getElementById('emp-role').value;
  const department_ID = document.getElementById('emp-dept').value || null;
  const designation_code = document.getElementById('emp-designation').value || null;
  const location_code = document.getElementById('emp-location').value || null;
  
  const payload = {
    firstName,
    lastName,
    email,
    phone,
    dateOfJoining,
    status,
    role,
    department_ID,
    designation_code,
    location_code
  };
  
  if (!id) {
    const safeFirst = firstName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const safeLast = lastName.toLowerCase().replace(/[^a-z0-9]/g, '');
    payload.userId = `${safeFirst}${safeLast}`;
  }
  
  showLoader(true);
  try {
    if (id) {
      // Update
      await apiCall(`/Employees(${id})`, {
        method: 'PATCH',
        body: payload
      });
      showToast('Employee updated successfully.', 'success');
    } else {
      // Create
      await apiCall('/Employees', {
        method: 'POST',
        body: payload
      });
      showToast('Employee created successfully.', 'success');
    }
    
    hideEmployeeModal();
    // Reload all employees
    const emps = await apiCall('/Employees');
    state.employees = emps || [];
    applyFilters();
    
  } catch (err) {
    console.error('Failed to save employee:', err);
  } finally {
    showLoader(false);
  }
}

// Delete Employee
async function deleteEmployee(id) {
  if (!confirm('Are you sure you want to delete this employee record?')) return;
  
  showLoader(true);
  try {
    await apiCall(`/Employees(${id})`, {
      method: 'DELETE'
    });
    
    showToast('Employee deleted successfully.', 'success');
    
    // Reload all employees
    const emps = await apiCall('/Employees');
    state.employees = emps || [];
    applyFilters();
    
  } catch (err) {
    console.error('Failed to delete employee:', err);
  } finally {
    showLoader(false);
  }
}

// Export Edit/Delete functions to global scope for HTML onclick bindings
window.editEmployee = showEmployeeModal;
window.deleteEmployee = deleteEmployee;
window.hideEmployeeModal = hideEmployeeModal;
window.saveEmployee = saveEmployee;
window.viewEmployeeDetails = showEmployeeDetails;
window.hideEmployeeDetailsModal = hideEmployeeDetailsModal;

function showEmployeeDetails(id) {
  const emp = state.employees.find(e => e.ID === id);
  if (!emp) return;
  
  const deptName = state.departments.find(d => d.ID === emp.department_ID)?.name || 'None';
  const designationName = state.designations.find(d => d.code === emp.designation_code)?.name || 'None';
  const locationName = state.locations.find(l => l.code === emp.location_code)?.name || 'None';
  
  let passwordSection = '';
  if (emp.isFirstLogin === true || emp.isFirstLogin === 1 || emp.isFirstLogin === 'true') {
    const defaultPassword = `${emp.employeeId}@${emp.lastName}`;
    passwordSection = `
      <div style="margin-bottom: 16px;">
        <span style="display: block; font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Default Password</span>
        <div style="display: flex; align-items: center; gap: 8px;">
          <strong class="password-text-detail" style="font-family: monospace; font-size: 1rem; color: var(--text-main);" data-password="${defaultPassword}">••••••••</strong>
          <button class="icon-btn" onclick="toggleDetailPasswordView(this)" style="padding: 4px;" title="View Default Password">
            <i data-lucide="eye" style="width: 14px; height: 14px;"></i>
          </button>
        </div>
      </div>
    `;
  } else {
    passwordSection = `
      <div style="margin-bottom: 16px;">
        <span style="display: block; font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Default Password</span>
        <strong style="color: var(--success); font-size: 0.9rem; font-weight: 500; display: inline-flex; align-items: center; gap: 4px;">
          <i data-lucide="shield-check" style="width: 16px; height: 16px; stroke: var(--success);"></i> Changed by Employee
        </strong>
      </div>
    `;
  }
  
  const content = document.getElementById('employee-details-content');
  content.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 16px;">
      <div style="display: flex; align-items: center; gap: 16px; border-bottom: var(--glass-border); padding-bottom: 16px; margin-bottom: 8px;">
        <div class="avatar" style="background-color: var(--primary-glow); color: var(--primary); font-weight: bold; width: 48px; height: 48px; font-size: 1.25rem;">
          ${(emp.firstName || 'E')[0]}
        </div>
        <div>
          <h4 style="font-size: 1.2rem; font-weight: 600; margin: 0; color: var(--text-main);">${emp.firstName} ${emp.lastName}</h4>
          <span style="font-size: 0.85rem; color: var(--text-muted);">${emp.role}</span>
        </div>
      </div>
      
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
        <div>
          <span style="display: block; font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Employee ID</span>
          <strong style="color: var(--text-main); font-family: monospace;">${emp.employeeId || 'Not Assigned'}</strong>
        </div>
        <div>
          <span style="display: block; font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">User ID</span>
          <strong style="color: var(--text-main);">${emp.userId || 'None'}</strong>
        </div>
        <div>
          <span style="display: block; font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Email</span>
          <span style="color: var(--text-main);">${emp.email}</span>
        </div>
        <div>
          <span style="display: block; font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Phone</span>
          <span style="color: var(--text-main);">${emp.phone || 'None'}</span>
        </div>
        <div>
          <span style="display: block; font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Date of Joining</span>
          <span style="color: var(--text-main);">${emp.dateOfJoining}</span>
        </div>
        <div>
          <span style="display: block; font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Status</span>
          <span class="badge badge-${emp.status === 'Active' ? 'success' : emp.status === 'Inactive' ? 'high' : 'low'}">${emp.status}</span>
        </div>
        <div>
          <span style="display: block; font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Department</span>
          <span style="color: var(--text-main);">${deptName}</span>
        </div>
        <div>
          <span style="display: block; font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Designation</span>
          <span style="color: var(--text-main);">${designationName}</span>
        </div>
        <div>
          <span style="display: block; font-size: 0.75rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Location</span>
          <span style="color: var(--text-main);">${locationName}</span>
        </div>
      </div>
      
      <div style="border-top: var(--glass-border); padding-top: 16px; margin-top: 8px;">
        ${passwordSection}
      </div>
    </div>
  `;
  
  const modal = document.getElementById('employee-details-modal-overlay');
  modal.classList.add('show');
  lucide.createIcons();
}

function hideEmployeeDetailsModal() {
  const modal = document.getElementById('employee-details-modal-overlay');
  modal.classList.remove('show');
}

function togglePasswordView(btn) {
  const span = btn.parentElement.querySelector('.password-text');
  const defaultPass = span.getAttribute('data-password');
  if (span.textContent === '••••••••') {
    span.textContent = defaultPass;
    btn.innerHTML = '<i data-lucide="eye-off" style="width: 14px; height: 14px;"></i>';
  } else {
    span.textContent = '••••••••';
    btn.innerHTML = '<i data-lucide="eye" style="width: 14px; height: 14px;"></i>';
  }
  lucide.createIcons();
}
window.togglePasswordView = togglePasswordView;

function toggleDetailPasswordView(btn) {
  const span = btn.parentElement.querySelector('.password-text-detail');
  const defaultPass = span.getAttribute('data-password');
  if (span.textContent === '••••••••') {
    span.textContent = defaultPass;
    btn.innerHTML = '<i data-lucide="eye-off" style="width: 14px; height: 14px;"></i>';
  } else {
    span.textContent = '••••••••';
    btn.innerHTML = '<i data-lucide="eye" style="width: 14px; height: 14px;"></i>';
  }
  lucide.createIcons();
}
window.toggleDetailPasswordView = toggleDetailPasswordView;

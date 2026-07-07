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
  switchAdminTab('dashboard');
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
  const url = (endpoint.startsWith('/dashboard-service') || endpoint.startsWith('/notification-service'))
    ? endpoint
    : `${API_BASE}${endpoint}`;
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

// Global Refresh Handler
async function triggerRefresh() {
  const refreshBtn = document.getElementById('refresh-btn');
  if (refreshBtn) {
    refreshBtn.classList.add('spinning');
  }
  showLoader(true);
  try {
    await loadMetadataAndEmployees();
    showToast('Employee records refreshed successfully', 'success');
  } catch (err) {
    showToast('Failed to refresh: ' + err.message, 'error');
  } finally {
    setTimeout(() => {
      showLoader(false);
      if (refreshBtn) {
        refreshBtn.classList.remove('spinning');
      }
    }, 500);
  }
}
window.triggerRefresh = triggerRefresh;


function updateDeptDropdown(role, selectedDeptId = '') {
  const empDept = document.getElementById('emp-dept');
  empDept.innerHTML = '<option value="">None</option>';
  
  let filtered = [];
  if (role === 'HR') {
    filtered = state.departments.filter(d => d.name === 'Human Resources');
  } else if (role === 'IT') {
    filtered = state.departments.filter(d => d.name === 'IT');
  } else if (role === 'Manager') {
    filtered = state.departments.filter(d => ['Engineering', 'Sales', 'Marketing', 'Finance', 'Operations'].includes(d.name));
  } else {
    filtered = state.departments;
  }
  
  filtered.forEach(dept => {
    const isSelected = dept.ID === selectedDeptId ? 'selected' : '';
    empDept.innerHTML += `<option value="${dept.ID}" ${isSelected}>${dept.name}</option>`;
  });
}

function updateDesignationDropdown(role, deptId, selectedDesigCode = '') {
  const empDesig = document.getElementById('emp-designation');
  empDesig.innerHTML = '<option value="">None</option>';
  
  const dept = state.departments.find(d => d.ID === deptId);
  const deptName = dept ? dept.name : '';
  
  let filtered = [];
  if (deptName === 'Human Resources') {
    if (role === 'Manager') {
      filtered = state.designations.filter(d => d.code === 'SR_HR_MGR' || d.code === 'HR');
    } else {
      filtered = state.designations.filter(d => ['HR_EXE', 'HR_ASC', 'HR_LEAD'].includes(d.code));
    }
  } else if (deptName === 'IT') {
    if (role === 'Manager') {
      filtered = state.designations.filter(d => d.code === 'SYS_ADMIN' || d.code === 'IT');
    } else {
      filtered = state.designations.filter(d => ['IT_L1', 'IT_L2', 'NET_ENG', 'DEVOP_ENG'].includes(d.code));
    }
  } else if (deptName === 'Engineering') {
    if (role === 'Manager') {
      filtered = state.designations.filter(d => ['ENG_MGR', 'MGR'].includes(d.code));
    } else {
      filtered = state.designations.filter(d => ['DEV', 'SDEV', 'QA_ENG', 'PROD_OWN'].includes(d.code));
    }
  } else if (deptName === 'Sales') {
    if (role === 'Manager') {
      filtered = state.designations.filter(d => d.code === 'SALES_MGR');
    } else {
      filtered = state.designations.filter(d => ['SALES_EXE', 'SALES_REP'].includes(d.code));
    }
  } else if (deptName === 'Marketing') {
    if (role === 'Manager') {
      filtered = state.designations.filter(d => d.code === 'MKT_MGR');
    } else {
      filtered = state.designations.filter(d => ['MKT_SPEC', 'MKT_ASC'].includes(d.code));
    }
  } else if (deptName === 'Finance') {
    if (role === 'Manager') {
      filtered = state.designations.filter(d => d.code === 'FIN_MGR');
    } else {
      filtered = state.designations.filter(d => ['FIN_ANALYST', 'ACCOUNTANT'].includes(d.code));
    }
  } else if (deptName === 'Operations') {
    if (role === 'Manager') {
      filtered = state.designations.filter(d => d.code === 'OPS_MGR');
    } else {
      filtered = state.designations.filter(d => ['OPS_ASC', 'OPS_ANALYST'].includes(d.code));
    }
  } else {
    filtered = state.designations;
  }
  
  filtered.forEach(desig => {
    const isSelected = desig.code === selectedDesigCode ? 'selected' : '';
    empDesig.innerHTML += `<option value="${desig.code}" ${isSelected}>${desig.name} (${desig.level})</option>`;
  });
}

function updateLocationDropdown(country, selectedLocCode = '') {
  const empLoc = document.getElementById('emp-location');
  empLoc.innerHTML = '<option value="">Select City / Office</option>';
  
  if (!country) return;
  
  const filtered = state.locations.filter(l => l.country === country);
  filtered.forEach(loc => {
    const isSelected = loc.code === selectedLocCode ? 'selected' : '';
    empLoc.innerHTML += `<option value="${loc.code}" ${isSelected}>${loc.name} - ${loc.city}</option>`;
  });
}

// Populate dropdown elements
function populateDropdowns() {
  const filterDept = document.getElementById('filter-dept');
  const empDept = document.getElementById('emp-dept');
  const empDesig = document.getElementById('emp-designation');
  const empLoc = document.getElementById('emp-location');
  const empRole = document.getElementById('emp-role');
  const empCountry = document.getElementById('emp-country');
  
  // Clear lists
  filterDept.innerHTML = '<option value="">All Departments</option>';
  empDept.innerHTML = '<option value="">None</option>';
  empDesig.innerHTML = '<option value="">None</option>';
  empLoc.innerHTML = '<option value="">Select City / Office</option>';
  
  state.departments.forEach(dept => {
    filterDept.innerHTML += `<option value="${dept.ID}">${dept.name}</option>`;
  });
  
  // Wire dynamic dependencies
  empRole.onchange = () => {
    updateDeptDropdown(empRole.value);
    updateDesignationDropdown(empRole.value, empDept.value);
  };
  
  empDept.onchange = () => {
    updateDesignationDropdown(empRole.value, empDept.value);
  };
  
  empCountry.onchange = () => {
    updateLocationDropdown(empCountry.value);
  };
}

// Render the employee table rows
function renderEmployeeTable(list) {
  const tbody = document.getElementById('employees-list-body');
  tbody.innerHTML = '';
  
  // Set count badge
  const badge = document.getElementById('employee-count-badge');
  if (badge) {
    const total = (state.employees && state.employees.length) || list.length;
    badge.textContent = `(Showing ${list.length} of ${total})`;
  }
  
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
    
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
        <div style="font-weight: 600; color: var(--text-main); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${emp.firstName} ${emp.lastName}</div>
      </td>
      <td style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"><code>${emp.employeeId}</code></td>
      <td style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${emp.email}">${emp.email}</td>
      <td style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"><span class="user-role-badge">${emp.role}</span></td>
      <td style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${deptName}</td>
      <td style="text-align: right; overflow: visible; white-space: nowrap;">
        <div style="display: inline-flex; gap: 8px; justify-content: flex-end; align-items: center;">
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
    'emp-country',
    'emp-location'
  ];
  
  if (id) {
    title.textContent = 'Edit Employee Profile';
    
    // Find employee
    const emp = state.employees.find(e => e.ID === id);
    if (emp) {
      document.getElementById('emp-first-name').value = emp.firstName || '';
      document.getElementById('emp-last-name').value = emp.lastName || '';
      
      let phoneCode = '+91';
      let phoneNum = emp.phone || '';
      if (emp.phone && emp.phone.startsWith('+')) {
        const parts = emp.phone.split(' ');
        if (parts.length > 1) {
          phoneCode = parts[0];
          phoneNum = parts.slice(1).join(' ');
        }
      }
      document.getElementById('emp-phone-code').value = phoneCode;
      document.getElementById('emp-phone').value = phoneNum;
      
      document.getElementById('emp-joining-date').value = emp.dateOfJoining || '';
      document.getElementById('emp-status').value = emp.status || 'Active';
      document.getElementById('emp-role').value = emp.role || 'Candidate';
      
      updateDeptDropdown(emp.role || 'Candidate', emp.department_ID || '');
      updateDesignationDropdown(emp.role || 'Candidate', emp.department_ID || '', emp.designation_code || '');
      
      const loc = state.locations.find(l => l.code === emp.location_code);
      const country = loc ? loc.country : '';
      document.getElementById('emp-country').value = country;
      updateLocationDropdown(country, emp.location_code || '');
    }
    
    // Disable permanent fields when editing
    fieldsToLock.forEach(fieldId => {
      document.getElementById(fieldId).disabled = true;
    });
  } else {
    title.textContent = 'Add New Employee';
    
    document.getElementById('emp-phone-code').value = '+91';
    updateDeptDropdown('');
    updateDesignationDropdown('');
    document.getElementById('emp-country').value = '';
    updateLocationDropdown('');
    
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
  
  const phoneCode = document.getElementById('emp-phone-code').value;
  const phoneNumber = document.getElementById('emp-phone').value.trim();
  const phone = phoneNumber ? `${phoneCode} ${phoneNumber}` : '';
  
  const dateOfJoining = document.getElementById('emp-joining-date').value;
  const status = document.getElementById('emp-status').value;
  const role = document.getElementById('emp-role').value;
  const department_ID = document.getElementById('emp-dept').value || null;
  const designation_code = document.getElementById('emp-designation').value || null;
  const location_code = document.getElementById('emp-location').value || null;
  
  const payload = {
    firstName,
    lastName,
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
          <button class="icon-btn" onclick="copyDetailPassword('${defaultPassword}')" style="padding: 4px;" title="Copy Default Password">
            <i data-lucide="copy" style="width: 14px; height: 14px;"></i>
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

function copyDetailPassword(password) {
  navigator.clipboard.writeText(password).then(() => {
    showToast('Default password copied to clipboard!', 'success');
  }).catch(err => {
    console.error('Failed to copy password:', err);
    showToast('Failed to copy password.', 'error');
  });
}
window.copyDetailPassword = copyDetailPassword;

// ==========================================================================
// Admin Dashboard Tab Toggling & Rendering
// ==========================================================================

function switchAdminTab(tab) {
  const dashboardTab = document.getElementById('nav-dashboard');
  const directoryTab = document.getElementById('nav-directory');
  const dashboardView = document.getElementById('dashboard-view');
  const directoryView = document.getElementById('directory-view');
  const title = document.getElementById('page-title');

  if (tab === 'dashboard') {
    dashboardTab.classList.add('active');
    directoryTab.classList.remove('active');
    dashboardView.style.display = 'block';
    directoryView.style.display = 'none';
    title.textContent = 'Admin Dashboard';
    renderAdminDashboard();
  } else {
    dashboardTab.classList.remove('active');
    directoryTab.classList.add('active');
    dashboardView.style.display = 'none';
    directoryView.style.display = 'block';
    title.textContent = 'Employee Management';
  }
}
window.switchAdminTab = switchAdminTab;

// Greeting Helper
function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 18) return 'Good Afternoon';
  return 'Good Evening';
}

function renderAnnouncementSection(role) {
  const announcements = [
    { title: 'Security Advisory', desc: 'Review active dev user identities and credentials logs weekly.' },
    { title: 'Database Backup', desc: 'Manual system snapshots should be scheduled prior to next schema migration.' }
  ];

  let html = `
    <div class="glass-panel" style="margin-bottom: 24px;">
      <div class="panel-header" style="margin-bottom: 16px;">
        <h2><i data-lucide="megaphone" style="display:inline; margin-right:8px; width: 18px; height: 18px; color: var(--warning);"></i> Role Announcements</h2>
      </div>
      <div style="display:flex; flex-direction:column; gap:12px;">
  `;

  announcements.forEach(ann => {
    html += `
      <div class="announcement-card">
        <h4><i data-lucide="info" style="width: 14px; height: 14px; display: inline-block; vertical-align: middle;"></i> ${ann.title}</h4>
        <p style="font-size:0.78rem; color:var(--text-muted); line-height: 1.4;">${ann.desc}</p>
      </div>
    `;
  });

  html += `</div></div>`;
  return html;
}

function renderNotificationsPanel(notifications) {
  let listHtml = '';
  if (!notifications || notifications.length === 0) {
    listHtml = '<p style="color:var(--text-muted); font-size:0.82rem; text-align:center; padding: 20px;">No recent alerts or notifications.</p>';
  } else {
    listHtml = '<div style="display:flex; flex-direction:column; gap:10px;">';
    notifications.slice(0, 5).forEach(n => {
      const isUnread = n.status === 'Unread';
      const borderStyle = isUnread ? 'border-left: 3px solid var(--primary); padding-left: 8px;' : '';
      listHtml += `
        <div style="font-size: 0.8rem; border-bottom: 1px solid rgba(255,255,255,0.04); padding-bottom: 8px; ${borderStyle}">
          <div style="display:flex; justify-content:space-between; margin-bottom: 2px;">
            <strong style="color: var(--text-main); font-weight: 600;">${n.title}</strong>
            <span style="font-size:0.7rem; color:var(--text-muted);">${new Date(n.createdAt).toLocaleDateString()}</span>
          </div>
          <p style="color:var(--text-muted); font-size:0.78rem; line-height: 1.3;">${n.message}</p>
        </div>
      `;
    });
    listHtml += '</div>';
  }

  return `
    <div class="glass-panel" style="margin-bottom: 24px;">
      <div class="panel-header" style="margin-bottom: 16px;">
        <h2><i data-lucide="bell" style="display:inline; margin-right:8px; width: 18px; height: 18px; color: var(--primary);"></i> Recent Alerts</h2>
      </div>
      ${listHtml}
    </div>
  `;
}

function renderActivityTimeline(notifications) {
  let timelineItems = '';
  
  if (!notifications || notifications.length === 0) {
    timelineItems = '<p style="color:var(--text-muted); font-size:0.82rem; text-align:center; padding: 20px;">No recent activities logged.</p>';
  } else {
    timelineItems = '<div class="timeline">';
    notifications.slice(0, 5).forEach((n, idx) => {
      let badgeType = 'info';
      if (n.title.toLowerCase().includes('approve') || n.title.toLowerCase().includes('verif') || n.title.toLowerCase().includes('confirm')) {
        badgeType = 'success';
      } else if (n.title.toLowerCase().includes('reject') || n.title.toLowerCase().includes('fail') || n.title.toLowerCase().includes('issue')) {
        badgeType = 'error';
      } else if (n.title.toLowerCase().includes('assign') || n.title.toLowerCase().includes('request') || n.title.toLowerCase().includes('need')) {
        badgeType = 'warning';
      }
      
      timelineItems += `
        <div class="timeline-item ${badgeType}">
          <div class="timeline-header">
            <span>${n.type || 'Activity'}</span>
            <span>${new Date(n.createdAt).toLocaleTimeString()}</span>
          </div>
          <div class="timeline-body">
            <strong>${n.title}:</strong> ${n.message}
          </div>
        </div>
      `;
    });
    timelineItems += '</div>';
  }

  return `
    <div class="glass-panel" style="margin-bottom: 24px;">
      <div class="panel-header" style="margin-bottom: 16px;">
        <h2><i data-lucide="activity" style="display:inline; margin-right:8px; width: 18px; height: 18px; color: var(--success);"></i> Activity Timeline</h2>
      </div>
      ${timelineItems}
    </div>
  `;
}

async function renderAdminDashboard() {
  const container = document.getElementById('dashboard-view');
  // Render skeleton loader first
  container.innerHTML = `
    <div class="greeting-banner skeleton" style="height: 100px; width: 100%; border-radius: var(--radius-lg); margin-bottom: 24px;"></div>
    <div class="grid-4" style="margin-bottom: 24px;">
      <div class="glass-panel skeleton" style="height: 120px;"></div>
      <div class="glass-panel skeleton" style="height: 120px;"></div>
      <div class="glass-panel skeleton" style="height: 120px;"></div>
      <div class="glass-panel skeleton" style="height: 120px;"></div>
    </div>
    <div class="dashboard-grid-layout">
      <div class="glass-panel skeleton" style="height: 350px; width: 100%;"></div>
      <div style="display: flex; flex-direction: column; gap: 24px; width: 100%;">
        <div class="glass-panel skeleton" style="height: 200px;"></div>
      </div>
    </div>
  `;

  try {
    const stats = await apiCall('/dashboard-service/DashboardSummary()');
    
    // Fetch notifications
    const notifications = await apiCall('/notification-service/MyNotifications()').catch(() => []);

    const greeting = getGreeting();
    
    container.innerHTML = `
      <!-- Greeting Banner -->
      <div class="greeting-banner">
        <div>
          <h1>${greeting}, System Administrator!</h1>
          <p>Nexus360 Organizational Console. Monitor overall workforce metrics, pending approvals, and physical hardware inventories.</p>
        </div>
        <div style="font-size: 2.5rem;">👑</div>
      </div>

      <!-- Quick Actions Grid Section -->
      <div class="glass-panel" style="margin-bottom: 24px;">
        <div class="panel-header" style="margin-bottom: 16px;">
          <h2><i data-lucide="zap" style="display:inline; margin-right:8px; width: 18px; height: 18px; color: var(--primary);"></i> Admin Command Shortcuts</h2>
        </div>
        <div class="quick-actions-grid">
          <div class="quick-action-btn" onclick="showEmployeeModal(null);">
            <i data-lucide="user-plus"></i>
            <span>Add Employee</span>
          </div>
          <div class="quick-action-btn" onclick="switchAdminTab('directory');">
            <i data-lucide="users"></i>
            <span>View Employees</span>
          </div>
          <div class="quick-action-btn" onclick="showToast('Inventory Management is handled in the IT support console.', 'info');">
            <i data-lucide="laptop"></i>
            <span>Manage Assets</span>
          </div>
          <div class="quick-action-btn" onclick="showToast('Department master data is read-only in this version.', 'info');">
            <i data-lucide="building"></i>
            <span>Manage Depts</span>
          </div>
          <div class="quick-action-btn" onclick="showToast('Standard reports are compiled dynamically at end of month.', 'success');">
            <i data-lucide="bar-chart-3"></i>
            <span>View Reports</span>
          </div>
        </div>
      </div>

      <!-- Overview Stats (Grid of 4) -->
      <div class="grid-4" style="margin-bottom: 24px;">
        <!-- Total Employees Card -->
        <div class="glass-panel stat-card" onclick="switchAdminTab('directory')" style="cursor:pointer;">
          <div class="stat-icon" style="background-color: rgba(99, 102, 241, 0.15)">
            <i data-lucide="users"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.totalEmployees}</span>
            <span class="stat-label">Total Employees</span>
          </div>
        </div>

        <!-- Total Assets Card -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(6, 182, 212, 0.15); color: var(--info);">
            <i data-lucide="archive"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.totalAssets}</span>
            <span class="stat-label">Total Assets</span>
          </div>
        </div>

        <!-- Pending approvals -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(239, 68, 68, 0.15); color: var(--error);">
            <i data-lucide="clipboard-list"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.pendingApprovals}</span>
            <span class="stat-label">Pending Approvals</span>
          </div>
        </div>

        <!-- Added this month -->
        <div class="glass-panel stat-card">
          <div class="stat-icon" style="background-color: rgba(16, 185, 129, 0.15); color: var(--success);">
            <i data-lucide="user-plus"></i>
          </div>
          <div class="stat-info">
            <span class="stat-num">${stats.employeesAddedThisMonth}</span>
            <span class="stat-label">Added This Month</span>
          </div>
        </div>
      </div>

      <!-- Role Distribution cards (Grid of 6) -->
      <div style="margin-bottom: 24px;">
        <h2 style="margin-bottom:14px; font-size:1.25rem;">Staff & Asset Allocations Overview</h2>
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap:12px;">
          
          <div class="glass-panel stat-card" style="border-top:3px solid var(--text-muted); padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${stats.totalCandidates}</span>
              <span class="stat-label">Candidates</span>
            </div>
          </div>

          <div class="glass-panel stat-card" style="border-top:3px solid var(--warning); padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${stats.totalHR}</span>
              <span class="stat-label">HR Staff</span>
            </div>
          </div>

          <div class="glass-panel stat-card" style="border-top:3px solid var(--info); padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${stats.totalManagers}</span>
              <span class="stat-label">Managers</span>
            </div>
          </div>

          <div class="glass-panel stat-card" style="border-top:3px solid var(--primary); padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${stats.totalIT}</span>
              <span class="stat-label">IT Staff</span>
            </div>
          </div>

          <div class="glass-panel stat-card" style="border-top:3px solid #10b981; padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${stats.assetsAllocated}</span>
              <span class="stat-label">Active Assets</span>
            </div>
          </div>

          <div class="glass-panel stat-card" style="border-top:3px solid var(--secondary); padding:16px;">
            <div class="stat-info">
              <span class="stat-num">${stats.onboardingPending}</span>
              <span class="stat-label">Pending Onboarding</span>
            </div>
          </div>

        </div>
      </div>

      <!-- Dashboard Layout Grid -->
      <div class="dashboard-grid-layout">
        
        <!-- Left: System Activity Logs / Audit summary -->
        <div class="glass-panel" style="padding: 24px;">
          <div class="panel-header" style="border-bottom: var(--glass-border); padding-bottom: 12px; margin-bottom: 16px;">
            <h2>System Administration</h2>
          </div>
          <p style="color:var(--text-muted); font-size:0.875rem; margin-bottom: 20px; line-height: 1.5;">
            You are logged into the Standalone Admin Console. As an administrator, you have direct write permissions on the core employee directory. Use this work center to add new active profiles, change access roles, or execute department structure configurations.
          </p>
          <div style="display:flex; gap:12px;">
            <button class="btn-primary" onclick="showEmployeeModal(null);">
              <i data-lucide="user-plus"></i> Create New Employee Profile
            </button>
            <button class="btn-primary" style="background:var(--bg-hover); color:var(--text-main); border:var(--glass-border);" onclick="switchAdminTab('directory');">
              <i data-lucide="users"></i> Open Employee Table
            </button>
          </div>
        </div>

        <!-- Right: Activity Feed, Alerts & Announcements -->
        <div style="display:flex; flex-direction:column; gap:24px;">
          ${renderActivityTimeline(notifications)}
          ${renderNotificationsPanel(notifications)}
          ${renderAnnouncementSection('admin')}
        </div>

      </div>
    `;

    lucide.createIcons();
  } catch (err) {
    container.innerHTML = `<div class="glass-panel"><h2>Error loading dashboard</h2><p>${err.message}</p></div>`;
  }
}
window.renderAdminDashboard = renderAdminDashboard;

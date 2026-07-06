/* ==========================================================================
   Core Application Shell
   ========================================================================== */

// Global State
const state = {
  activeRole: sessionStorage.getItem('onboard_active_role') || null,
  theme: localStorage.getItem('onboard_theme') || 'dark',
  userProfile: JSON.parse(sessionStorage.getItem('onboard_user_profile')) || null,
  notifications: [],
  currentPage: 'dashboard',
  candidateId: sessionStorage.getItem('onboard_candidate_id') || null,
  authToken: sessionStorage.getItem('onboard_auth_token') || null,
  isFirstLogin: sessionStorage.getItem('onboard_is_first_login') === 'true'
};

// API Base URLs
const API_BASE = '';

// Helper to encode headers using active logged-in employee token
const getAuthHeaders = () => {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  };
  
  if (state.authToken) {
    headers['Authorization'] = `Basic ${state.authToken}`;
  }
  
  return headers;
};

// Unified OData fetch utility
async function apiCall(endpoint, options = {}) {
  const headers = getAuthHeaders();
  const url = `${API_BASE}${endpoint}`;
  
  const config = {
    ...options,
    headers: {
      ...headers,
      ...options.headers
    }
  };
  
  if (config.body && typeof config.body === 'object') {
    config.body = JSON.stringify(config.body);
  }
  
  try {
    const response = await fetch(url, config);
    
    // Handle binary OData downloads
    if (options.isDownload) {
      if (!response.ok) throw new Error('Download failed');
      return response;
    }
    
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

// Navigation Configurations based on role
const navConfigs = {
  candidate: [
    { id: 'dashboard', label: 'My Dashboard', icon: 'layout-dashboard' },
    { id: 'tasks', label: 'My Tasks', icon: 'check-square' },
    { id: 'documents', label: 'My Documents', icon: 'file-text' },
    { id: 'assets', label: 'My Assets', icon: 'laptop' }
  ],
  hr: [
    { id: 'dashboard', label: 'HR Home', icon: 'layout-dashboard' },
    { id: 'candidates', label: 'Candidates', icon: 'users' },
    { id: 'documents', label: 'Document Queue', icon: 'file-check' },
    { id: 'audit', label: 'Audit Trails', icon: 'shield-alert' }
  ],
  manager: [
    { id: 'dashboard', label: 'Manager Home', icon: 'layout-dashboard' },
    { id: 'approvals', label: 'Approvals', icon: 'clipboard-list' },
    { id: 'team', label: 'My Team', icon: 'users' },
    { id: 'assets', label: 'Asset Requests', icon: 'laptop' },
    { id: 'ai-assistant', label: 'AI Recruiter', icon: 'bot' }
  ],
  it: [
    { id: 'dashboard', label: 'IT Console', icon: 'layout-dashboard' },
    { id: 'assets', label: 'Asset Management', icon: 'laptop' },
    { id: 'allocations', label: 'Hardware Requests', icon: 'truck' }
  ]
};

// Initialize Application Shell
document.addEventListener('DOMContentLoaded', () => {
  setupTheme();
  setupNotifications();
  setupLogoutButton();
  initializeAppState();
});

// Theme Management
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

// Logout Button Listener
function setupLogoutButton() {
  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', handleLogout);
  }
}

// State Loading and UI Rendering
async function initializeAppState() {
  const appContainer = document.querySelector('.app-container');
  const logoutBtn = document.getElementById('logout-btn');
  
  if (!state.authToken) {
    appContainer.classList.add('login-mode');
    if (logoutBtn) logoutBtn.style.display = 'none';
    const viewport = document.getElementById('content-viewport');
    renderLoginForm(viewport);
    
    // Hide loader for unauthenticated users so they can see the login screen
    const loader = document.getElementById('loading-overlay');
    if (loader) {
      loader.style.opacity = '0';
      loader.style.pointerEvents = 'none';
    }
    return;
  }
  
  appContainer.classList.remove('login-mode');
  
  if (state.isFirstLogin) {
    appContainer.classList.add('first-login-mode');
    if (logoutBtn) logoutBtn.style.display = 'inline-flex';
    const viewport = document.getElementById('content-viewport');
    renderChangePasswordForm(viewport);
    
    const loader = document.getElementById('loading-overlay');
    if (loader) {
      loader.style.opacity = '0';
      loader.style.pointerEvents = 'none';
    }
    return;
  }
  
  appContainer.classList.remove('first-login-mode');
  if (logoutBtn) logoutBtn.style.display = 'inline-flex';
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    // 1. Fetch user context profile
    const profile = await apiCall('/employee-service/CurrentUser()');
    state.userProfile = profile;
    
    // Update User Pill UI
    document.getElementById('user-display-name').textContent = profile.name || 'Mock User';
    document.getElementById('user-display-role').textContent = state.activeRole.toUpperCase();
    document.getElementById('user-avatar').textContent = (profile.name || 'M')[0];
    
    // 2. Render Navigation Menu
    renderNavigation();
    
    // 3. Load Current View
    await loadView();
    
    // 4. Update notifications counts
    await refreshNotifications();
    
  } catch (err) {
    console.error('Failed to initialize app state:', err);
    handleLogout();
  } finally {
    // Hide Loader
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Render dynamic Login form UI inside content-viewport
function renderLoginForm(container) {
  container.innerHTML = `
    <div class="glass-panel" style="max-width: 400px; width: 100%; padding: 40px; box-shadow: var(--shadow-lg); margin: 20px; box-sizing: border-box;">
      <div style="text-align: center; margin-bottom: 30px;">
        <i data-lucide="shield-check" style="width: 48px; height: 48px; color: var(--primary); margin-bottom: 12px; display: inline-block;"></i>
        <h2 style="font-family: var(--font-heading); font-weight: 700; font-size: 1.8rem; margin-bottom: 6px; color: var(--text-main);">OnboardPortal</h2>
        <p style="color: var(--text-muted); font-size: 0.85rem;">Employee & Onboarding Console</p>
      </div>
      
      <form id="login-form" onsubmit="handleLoginSubmit(event)">
        <div class="form-group">
          <label for="login-username">Employee ID *</label>
          <input type="text" id="login-username" class="form-control" placeholder="e.g. EMP-HR001" required />
        </div>
        
        <div class="form-group" style="margin-bottom: 24px;">
          <label for="login-password">Password *</label>
          <input type="password" id="login-password" class="form-control" placeholder="••••••••" required />
        </div>
        
        <button type="submit" class="btn-primary" style="width: 100%; justify-content: center; padding: 12px; display: inline-flex; align-items: center; gap: 8px;">
          Sign In <i data-lucide="arrow-right" style="width: 16px; height: 16px;"></i>
        </button>
      </form>
    </div>
  `;
  lucide.createIcons();
}

// Handle Login Submission
async function handleLoginSubmit(event) {
  event.preventDefault();
  const employeeId = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    const res = await fetch('/employee-service/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ employeeId, password })
    });
    
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error?.message || 'Invalid Employee ID or Password.');
    }
    
    const loginResult = data.value !== undefined ? data.value : data;
    if (loginResult.success) {
      const emp = loginResult.employee;
      const basicUser = emp.userId || emp.employeeId;
      
      // Store session
      state.authToken = btoa(basicUser + ':');
      state.activeRole = emp.role.toLowerCase();
      state.userProfile = { name: emp.firstName + ' ' + emp.lastName, ...emp };
      state.candidateId = emp.ID;
      state.isFirstLogin = !!emp.isFirstLogin;
      
      sessionStorage.setItem('onboard_auth_token', state.authToken);
      sessionStorage.setItem('onboard_active_role', state.activeRole);
      sessionStorage.setItem('onboard_user_profile', JSON.stringify(state.userProfile));
      sessionStorage.setItem('onboard_candidate_id', state.candidateId);
      sessionStorage.setItem('onboard_is_first_login', state.isFirstLogin ? 'true' : 'false');
      
      showToast('Welcome back, ' + emp.firstName + '!', 'success');
      
      const appContainer = document.querySelector('.app-container');
      appContainer.classList.remove('login-mode');
      
      state.currentPage = 'dashboard';
      await initializeAppState();
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

// Log out user
function handleLogout() {
  sessionStorage.removeItem('onboard_auth_token');
  sessionStorage.removeItem('onboard_active_role');
  sessionStorage.removeItem('onboard_user_profile');
  sessionStorage.removeItem('onboard_candidate_id');
  sessionStorage.removeItem('onboard_is_first_login');
  
  state.authToken = null;
  state.activeRole = null;
  state.userProfile = null;
  state.candidateId = null;
  state.isFirstLogin = false;
  state.currentPage = 'dashboard';
  
  initializeAppState();
}

// Render navigation options dynamically
function renderNavigation() {
  const list = document.getElementById('nav-list');
  list.innerHTML = '';
  
  const navs = navConfigs[state.activeRole] || [];
  
  navs.forEach(nav => {
    const li = document.createElement('li');
    if (nav.id === state.currentPage) li.className = 'active';
    
    li.innerHTML = `
      <a href="#" data-page="${nav.id}">
        <i data-lucide="${nav.icon}"></i>
        <span>${nav.label}</span>
      </a>
    `;
    
    li.querySelector('a').addEventListener('click', (e) => {
      e.preventDefault();
      document.querySelectorAll('#nav-list li').forEach(item => item.className = '');
      li.className = 'active';
      state.currentPage = nav.id;
      loadView();
    });
    
    list.appendChild(li);
  });
  
  lucide.createIcons();
}

// Dynamic View Switcher
async function loadView() {
  const viewport = document.getElementById('content-viewport');
  const title = document.getElementById('page-title');
  
  viewport.innerHTML = '';
  
  const pageId = state.currentPage;
  const role = state.activeRole;
  
  title.textContent = pageId.charAt(0).toUpperCase() + pageId.slice(1);
  
  try {
    if (role === 'candidate') {
      if (pageId === 'dashboard') renderCandidateDashboard(viewport);
      else if (pageId === 'tasks') renderCandidateTasks(viewport);
      else if (pageId === 'documents') renderCandidateDocuments(viewport);
      else if (pageId === 'assets') renderCandidateAssets(viewport);
    } 
    else if (role === 'hr') {
      if (pageId === 'dashboard') renderHRDashboard(viewport);
      else if (pageId === 'candidates') renderHRCandidates(viewport);
      else if (pageId === 'documents') renderHRDocuments(viewport);
      else if (pageId === 'audit') renderHRAudit(viewport);
    } 
    else if (role === 'manager') {
      if (pageId === 'dashboard') renderManagerDashboard(viewport);
      else if (pageId === 'approvals') renderManagerApprovals(viewport);
      else if (pageId === 'team') renderManagerTeam(viewport);
      else if (pageId === 'assets') renderManagerAssets(viewport);
      else if (pageId === 'ai-assistant') renderManagerAIAssistant(viewport);
    } 
    else if (role === 'it') {
      if (pageId === 'dashboard') renderITDashboard(viewport);
      else if (pageId === 'assets') renderITAssets(viewport);
      else if (pageId === 'allocations') renderITAllocations(viewport);
    }
  } catch (err) {
    viewport.innerHTML = `<div class="glass-panel"><h2>Error loading view</h2><p>${err.message}</p></div>`;
  }
  
  lucide.createIcons();
}

// Notifications Panel Handler
function setupNotifications() {
  const btn = document.getElementById('notif-btn');
  const dropdown = document.getElementById('notif-dropdown');
  const markReadBtn = document.getElementById('mark-all-read-btn');
  
  if (!btn || !dropdown || !markReadBtn) return;
  
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    dropdown.classList.toggle('show');
  });
  
  document.addEventListener('click', () => dropdown.classList.remove('show'));
  dropdown.addEventListener('click', (e) => e.stopPropagation());
  
  // Show notifications dropdown on hover with debounced closing delay
  const wrapper = document.querySelector('.notification-wrapper');
  let notifTimeout = null;

  const showDropdown = () => {
    if (notifTimeout) clearTimeout(notifTimeout);
    dropdown.classList.add('show');
  };

  const hideDropdown = () => {
    if (notifTimeout) clearTimeout(notifTimeout);
    notifTimeout = setTimeout(() => {
      dropdown.classList.remove('show');
    }, 250); // 250ms debounced window
  };

  if (wrapper) {
    wrapper.addEventListener('mouseenter', showDropdown);
    wrapper.addEventListener('mouseleave', hideDropdown);
  }
  dropdown.addEventListener('mouseenter', showDropdown);
  dropdown.addEventListener('mouseleave', hideDropdown);
  
  markReadBtn.addEventListener('click', async () => {
    try {
      await apiCall('/notification-service/markAllNotificationsRead', { method: 'POST' });
      showToast('All notifications marked as read', 'success');
      await refreshNotifications();
    } catch (err) {
      console.error(err);
    }
  });
}

// Fetch and redraw notifications dropdown list
async function refreshNotifications() {
  if (!state.authToken) return;
  try {
    const rawNotifs = await apiCall('/notification-service/MyNotifications()');
    state.notifications = rawNotifs || [];
    
    const countBadge = document.getElementById('notif-count');
    const unreadCount = state.notifications.filter(n => n.status === 'Unread').length;
    
    if (unreadCount > 0) {
      countBadge.textContent = unreadCount;
      countBadge.style.display = 'flex';
    } else {
      countBadge.style.display = 'none';
    }
    
    const list = document.getElementById('notif-list');
    list.innerHTML = '';
    
    if (state.notifications.length === 0) {
      list.innerHTML = '<div class="notif-empty">No notifications</div>';
      return;
    }
    
    state.notifications.forEach(n => {
      const item = document.createElement('div');
      item.className = 'notif-item';
      if (n.status === 'Unread') item.style.borderLeft = '3px solid var(--primary)';
      
      item.innerHTML = `
        <span class="notif-item-title">${n.title}</span>
        <span class="notif-item-msg">${n.message}</span>
      `;
      
      item.addEventListener('click', async () => {
        if (n.status === 'Unread') {
          try {
            await apiCall(`/notification-service/markNotificationRead`, {
              method: 'POST',
              body: { notificationId: n.ID }
            });
            await refreshNotifications();
          } catch (err) {
            console.error(err);
          }
        }
      });
      
      list.appendChild(item);
    });
  } catch (err) {
    console.error('Notifications refresh error:', err);
  }
}

// Export login functions to global scope
window.handleLoginSubmit = handleLoginSubmit;
window.handleLogout = handleLogout;

function renderChangePasswordForm(container) {
  container.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: center; min-height: calc(100vh - 160px); width: 100%;">
      <div class="glass-panel" style="max-width: 440px; width: 100%; padding: 40px; box-shadow: var(--shadow-lg); margin: 20px; box-sizing: border-box;">
        <div style="text-align: center; margin-bottom: 24px;">
          <i data-lucide="key-round" style="width: 48px; height: 48px; color: var(--primary); margin-bottom: 12px; display: inline-block;"></i>
          <h2 style="font-family: var(--font-heading); font-weight: 700; font-size: 1.6rem; margin-bottom: 6px; color: var(--text-main);">Change Default Password</h2>
          <p style="color: var(--text-muted); font-size: 0.85rem;">For security reasons, you must update your default password before accessing the portal.</p>
        </div>
        
        <form id="change-password-form" onsubmit="handleChangePasswordSubmit(event)">
          <div class="form-group">
            <label for="new-password">New Password *</label>
            <input type="password" id="new-password" class="form-control" placeholder="Enter new password" required />
          </div>
          
          <div class="form-group" style="margin-bottom: 24px;">
            <label for="confirm-password">Confirm New Password *</label>
            <input type="password" id="confirm-password" class="form-control" placeholder="Re-enter new password" required />
          </div>
          
          <button type="submit" class="btn-primary" style="width: 100%; justify-content: center; padding: 12px; display: inline-flex; align-items: center; gap: 8px;">
            Update Password <i data-lucide="check" style="width: 16px; height: 16px;"></i>
          </button>
        </form>
      </div>
    </div>
  `;
  lucide.createIcons();
}

async function handleChangePasswordSubmit(event) {
  event.preventDefault();
  const newPassword = document.getElementById('new-password').value;
  const confirmPassword = document.getElementById('confirm-password').value;
  
  if (newPassword !== confirmPassword) {
    showToast('Passwords do not match.', 'error');
    return;
  }
  
  const loader = document.getElementById('loading-overlay');
  loader.style.opacity = '1';
  loader.style.pointerEvents = 'auto';
  
  try {
    const res = await fetch('/employee-service/changePassword', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Basic ${state.authToken}`
      },
      body: JSON.stringify({
        employeeId: state.userProfile.employeeId,
        newPassword: newPassword
      })
    });
    
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error?.message || 'Failed to change password.');
    }
    
    showToast('Password changed successfully!', 'success');
    
    state.isFirstLogin = false;
    sessionStorage.setItem('onboard_is_first_login', 'false');
    
    const appContainer = document.querySelector('.app-container');
    appContainer.classList.remove('first-login-mode');
    
    await initializeAppState();
    
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
}

window.handleChangePasswordSubmit = handleChangePasswordSubmit;

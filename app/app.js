/* ==========================================================================
   Core Application Shell
   ========================================================================== */

// Global State
const state = {
  activeRole: localStorage.getItem('onboard_active_role') || 'candidate',
  theme: localStorage.getItem('onboard_theme') || 'dark',
  userProfile: null,
  notifications: [],
  currentPage: 'dashboard',
  candidateId: 'e0000000-0000-0000-0000-000000000004' // Fixed mock candidate ID from seed data
};

// API Base URLs
const API_BASE = '';

// Helper to encode headers for auth switching
const getAuthHeaders = () => {
  const credentials = {
    candidate: 'candidate:',
    hr: 'hr:',
    manager: 'manager:',
    it: 'it:'
  };
  
  const rawCreds = credentials[state.activeRole] || 'candidate:';
  const base64Creds = btoa(rawCreds);
  
  return {
    'Authorization': `Basic ${base64Creds}`,
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  };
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
  setupRoleSwitcher();
  setupNotifications();
  initializeAppState();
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

// Role Switcher Setup
function setupRoleSwitcher() {
  const select = document.getElementById('mock-user-select');
  select.value = state.activeRole;
  
  select.addEventListener('change', (e) => {
    state.activeRole = e.target.value;
    localStorage.setItem('onboard_active_role', state.activeRole);
    state.currentPage = 'dashboard'; // Reset page to default dashboard
    initializeAppState();
    showToast(`Switched active perspective to ${state.activeRole.toUpperCase()}`, 'success');
  });
}

// State Loading and UI Rendering
async function initializeAppState() {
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
    showToast('Failed to fetch user credentials.', 'error');
  } finally {
    // Hide Loader
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
  }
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
  
  // Clean viewport
  viewport.innerHTML = '';
  
  const pageId = state.currentPage;
  const role = state.activeRole;
  
  title.textContent = pageId.charAt(0).toUpperCase() + pageId.slice(1);
  
  try {
    // Dynamic import simulation / load components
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
  
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    dropdown.classList.toggle('show');
  });
  
  document.addEventListener('click', () => dropdown.classList.remove('show'));
  dropdown.addEventListener('click', (e) => e.stopPropagation());
  
  markReadBtn.addEventListener('click', async () => {
    try {
      await apiCall('/notification-service/markAllNotificationsRead()', { method: 'POST' });
      showToast('All notifications marked as read', 'success');
      await refreshNotifications();
    } catch (err) {
      console.error(err);
    }
  });
}

// Fetch and redraw notifications dropdown list
async function refreshNotifications() {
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

/* ==========================================================================
   AI Recruiting & Onboarding Assistant Component
   ========================================================================== */

async function renderManagerAIAssistant(container) {
  container.innerHTML = `
    <div class="grid-2">
      <!-- AI Chat Assistant Panel -->
      <div class="glass-panel ai-panel">
        <div class="panel-header">
          <h2><i data-lucide="bot" style="display:inline; margin-right:8px; stroke:var(--primary);"></i> AI Copilot Chat</h2>
          <span class="badge badge-success">AI Active</span>
        </div>
        
        <div class="ai-chat-body" id="ai-chat-body">
          <div class="ai-msg ai-msg-received">
            Hello! I am your AI Recruiting Copilot. Ask me questions about onboarding processes, inventory recommendations, candidate profiles, or try out the automated quick actions.
          </div>
        </div>
        
        <div class="ai-chat-footer">
          <input type="text" id="ai-chat-input" class="form-control" style="flex-grow:1;" placeholder="Ask AI about candidate profiles, onboarding status, etc." />
          <button class="btn-primary" id="ai-chat-send-btn" style="padding:10px 16px;">
            <i data-lucide="send"></i>
          </button>
        </div>
      </div>

      <!-- Quick AI Diagnostic Tools -->
      <div class="glass-panel">
        <div class="panel-header">
          <h2>AI Diagnostics Center</h2>
        </div>
        <p style="color:var(--text-muted); font-size:0.8rem; margin-bottom: 20px;">
          Execute complex reasoning and matching tasks instantly for candidate <strong>Alice Smith</strong>:
        </p>
        
        <div style="display:flex; flex-direction:column; gap:12px;">
          <!-- Tool 1: Asset Suggestion -->
          <div class="task-item" style="cursor:pointer;" onclick="triggerAISuggestAssets()" title="Run Asset Suggestion">
            <div class="stat-icon" style="width:36px; height:36px; background-color:rgba(99, 102, 241, 0.15)">
              <i data-lucide="cpu" style="width:16px; height:16px;"></i>
            </div>
            <div class="task-body">
              <span class="task-title">Suggest Hardware Package</span>
              <span class="task-desc" style="font-size:0.75rem;">Suggest hardware profile bundle based on Candidate designation.</span>
            </div>
          </div>

          <!-- Tool 2: Missing Documents check -->
          <div class="task-item" style="cursor:pointer;" onclick="triggerAIDetectMissing()" title="Run Missing Documents check">
            <div class="stat-icon" style="width:36px; height:36px; background-color:rgba(236, 72, 153, 0.15); color:var(--secondary);">
              <i data-lucide="alert-octagon" style="width:16px; height:16px;"></i>
            </div>
            <div class="task-body">
              <span class="task-title">Audit Mandatory Credentials</span>
              <span class="task-desc" style="font-size:0.75rem;">Scan profile database to list any missing required files.</span>
            </div>
          </div>

          <!-- Tool 3: Skill Verification -->
          <div class="task-item" style="cursor:pointer;" onclick="triggerAIRoleMatch()" title="Run Skills Audit">
            <div class="stat-icon" style="width:36px; height:36px; background-color:rgba(16, 185, 129, 0.15); color:var(--success);">
              <i data-lucide="award" style="width:16px; height:16px;"></i>
            </div>
            <div class="task-body">
              <span class="task-title">Compare Skills Against Role</span>
              <span class="task-desc" style="font-size:0.75rem;">Validate candidate resume skills against Associate Developer requirements.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  
  lucide.createIcons();
  
  // Wire Chat Controls
  const input = document.getElementById('ai-chat-input');
  const sendBtn = document.getElementById('ai-chat-send-btn');
  const chatBody = document.getElementById('ai-chat-body');
  
  const sendMessage = async () => {
    const text = input.value.trim();
    if (!text) return;
    
    input.value = '';
    
    // Add user message
    const userMsg = document.createElement('div');
    userMsg.className = 'ai-msg ai-msg-sent';
    userMsg.textContent = text;
    chatBody.appendChild(userMsg);
    
    // Add typing indicator
    const typing = document.createElement('div');
    typing.className = 'ai-msg ai-msg-received';
    typing.innerHTML = '<div class="spinner" style="width:16px; height:16px; display:inline-block;"></div> Copilot is thinking...';
    chatBody.appendChild(typing);
    chatBody.scrollTop = chatBody.scrollHeight;
    
    try {
      const response = await apiCall('/ai-service/askAI', {
        method: 'POST',
        body: { question: text }
      });
      
      typing.innerHTML = response.answer || 'I am sorry, I could not compute an answer to that.';
    } catch (err) {
      typing.textContent = 'Error: ' + err.message;
    }
    
    chatBody.scrollTop = chatBody.scrollHeight;
  };
  
  sendBtn.addEventListener('click', sendMessage);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendMessage();
  });
}

// AI Diagnostic Tools Handlers
async function triggerAISuggestAssets() {
  const chatBody = document.getElementById('ai-chat-body');
  
  const userMsg = document.createElement('div');
  userMsg.className = 'ai-msg ai-msg-sent';
  userMsg.textContent = '[Diagnostic Tool]: Suggest Hardware Package for Alice Smith';
  chatBody.appendChild(userMsg);
  
  const responseMsg = document.createElement('div');
  responseMsg.className = 'ai-msg ai-msg-received';
  responseMsg.innerHTML = '<div class="spinner" style="width:16px; height:16px; display:inline-block;"></div> Auditing designation database...';
  chatBody.appendChild(responseMsg);
  chatBody.scrollTop = chatBody.scrollHeight;
  
  try {
    const result = await apiCall('/ai-service/suggestAssetPackage', {
      method: 'POST',
      body: { employeeId: state.candidateId }
    });
    
    // Format suggestion result
    const bundle = JSON.parse(result.suggestedPackage || '[]');
    let bundleList = '<ul>';
    bundle.forEach(item => {
      bundleList += `<li><strong>${item}</strong></li>`;
    });
    bundleList += '</ul>';
    
    responseMsg.innerHTML = `
      <p><strong>Device Package Recommendation:</strong></p>
      ${bundleList}
      <p style="margin-top:8px; font-size:0.78rem; color:var(--text-muted);"><strong>AI Reasoning:</strong> ${result.reason}</p>
    `;
  } catch (err) {
    responseMsg.textContent = 'Failed to fetch hardware recommendations: ' + err.message;
  }
  chatBody.scrollTop = chatBody.scrollHeight;
}

async function triggerAIDetectMissing() {
  const chatBody = document.getElementById('ai-chat-body');
  
  const userMsg = document.createElement('div');
  userMsg.className = 'ai-msg ai-msg-sent';
  userMsg.textContent = '[Diagnostic Tool]: Scan Mandatory Credentials for Alice Smith';
  
  const responseMsg = document.createElement('div');
  responseMsg.className = 'ai-msg ai-msg-received';
  responseMsg.innerHTML = '<div class="spinner" style="width:16px; height:16px; display:inline-block;"></div> Auditing upload logs...';
  
  chatBody.appendChild(userMsg);
  chatBody.appendChild(responseMsg);
  chatBody.scrollTop = chatBody.scrollHeight;
  
  try {
    const result = await apiCall('/ai-service/detectMissingDocuments', {
      method: 'POST',
      body: { employeeId: state.candidateId }
    });
    
    const missing = JSON.parse(result.missingDocuments || '[]');
    
    if (result.completed) {
      responseMsg.innerHTML = `<p style="color:var(--success); font-weight:600;">✔ All mandatory documentation has been verified successfully.</p>`;
    } else {
      let missingList = '<ul>';
      missing.forEach(m => {
        missingList += `<li><span style="color:var(--error); font-weight:600;">${m}</span></li>`;
      });
      missingList += '</ul>';
      
      responseMsg.innerHTML = `
        <p><strong>Missing Mandatory Credentials:</strong></p>
        ${missingList}
        <p style="margin-top:8px; font-size:0.78rem; color:var(--text-muted);">Notifications have been dispatched to the candidate.</p>
      `;
    }
  } catch (err) {
    responseMsg.textContent = 'Diagnostic run failed: ' + err.message;
  }
  chatBody.scrollTop = chatBody.scrollHeight;
}

async function triggerAIRoleMatch() {
  const chatBody = document.getElementById('ai-chat-body');
  
  const userMsg = document.createElement('div');
  userMsg.className = 'ai-msg ai-msg-sent';
  userMsg.textContent = '[Diagnostic Tool]: Match Skills against Associate Developer';
  
  const responseMsg = document.createElement('div');
  responseMsg.className = 'ai-msg ai-msg-received';
  responseMsg.innerHTML = '<div class="spinner" style="width:16px; height:16px; display:inline-block;"></div> Parsing skills matrix...';
  
  chatBody.appendChild(userMsg);
  chatBody.appendChild(responseMsg);
  chatBody.scrollTop = chatBody.scrollHeight;
  
  try {
    const result = await apiCall('/ai-service/validateResumeAgainstRole', {
      method: 'POST',
      body: { employeeId: state.candidateId, roleName: 'Associate Developer' }
    });
    
    const matched = JSON.parse(result.matchedSkills || '[]');
    const missing = JSON.parse(result.missingSkills || '[]');
    
    responseMsg.innerHTML = `
      <p><strong>Designation Suitability Match Score:</strong> <strong style="color:var(--primary); font-size:1.1rem;">${result.matchScore}%</strong></p>
      <div style="margin-top:8px;">
        <p><strong>Matched Skills:</strong> <span style="color:var(--success);">${matched.join(', ')}</span></p>
        <p style="margin-top:4px;"><strong>Gaps Identified:</strong> <span style="color:var(--warning);">${missing.join(', ') || 'None'}</span></p>
      </div>
      <p style="margin-top:8px; font-size:0.78rem; color:var(--text-muted);"><strong>AI Summary:</strong> ${result.recommendation}</p>
    `;
  } catch (err) {
    responseMsg.textContent = 'Diagnostic run failed: ' + err.message;
  }
  chatBody.scrollTop = chatBody.scrollHeight;
}

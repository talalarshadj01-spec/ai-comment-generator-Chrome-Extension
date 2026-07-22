// ============================================================
//  popup.js — Extension Popup Controller (Groq API)
//  AI Reply Generator | Talal Arshad · Chrome Extension Developer
// ============================================================

'use strict';

// ── Element References ────────────────────────────────────────────────────────

const apiKeyInput  = document.getElementById('apiKeyInput');
const modelInput   = document.getElementById('modelInput');
const toggleVis    = document.getElementById('toggleVis');
const modelPills   = document.getElementById('modelPills');
const testBtn      = document.getElementById('testBtn');
const testStatus   = document.getElementById('testStatus');
const saveBtn      = document.getElementById('saveBtn');
const feedback     = document.getElementById('feedback');
const statusDot    = document.getElementById('statusDot');
const statusText   = document.getElementById('statusText');

// ── Init ──────────────────────────────────────────────────────────────────────

init();

/** Load saved settings and reflect them in the UI. */
async function init() {
  const settings = await chrome.storage.sync.get({
    groqApiKey: '',
    groqModel:  'llama-3.3-70b-versatile'
  });

  apiKeyInput.value = settings.groqApiKey || '';
  modelInput.value  = settings.groqModel  || 'llama-3.3-70b-versatile';

  // Sync model pills
  syncModelPills(settings.groqModel || 'llama-3.3-70b-versatile');

  // Update status
  const hasKey = Boolean(settings.groqApiKey);
  updateStatus(hasKey, hasKey ? 'Ready — Groq API configured' : 'Enter your Groq API key to get started');
}

// ── Event Listeners ───────────────────────────────────────────────────────────

/** Toggle API key visibility. */
toggleVis.addEventListener('click', () => {
  const isPassword = apiKeyInput.type === 'password';
  apiKeyInput.type = isPassword ? 'text' : 'password';
  toggleVis.textContent = isPassword ? 'Hide' : 'Show';
});

/** Model quick-select pills. */
modelPills.addEventListener('click', e => {
  const pill = e.target.closest('.model-pill');
  if (!pill) return;
  modelPills.querySelectorAll('.model-pill').forEach(p => p.classList.remove('active'));
  pill.classList.add('active');
  modelInput.value = pill.dataset.model;
});

/** Keep pills in sync when user types a model name. */
modelInput.addEventListener('input', () => {
  syncModelPills(modelInput.value.trim());
});

/** Enter key shortcuts. */
[apiKeyInput, modelInput].forEach(el => {
  el.addEventListener('keydown', e => { if (e.key === 'Enter') saveBtn.click(); });
});

/** Save settings. */
saveBtn.addEventListener('click', saveSettings);

/** Test connection. */
testBtn.addEventListener('click', testConnection);

// ── Core Functions ────────────────────────────────────────────────────────────

/** Validate and persist settings. */
async function saveSettings() {
  const groqApiKey = apiKeyInput.value.trim();
  const groqModel  = modelInput.value.trim() || 'llama-3.3-70b-versatile';

  if (!groqApiKey) {
    showFeedback('Please enter your Groq API key.', 'error');
    updateStatus(false, 'Groq API Key is required');
    return;
  }

  if (!groqApiKey.startsWith('gsk_')) {
    showFeedback('Invalid key format. Groq API keys start with gsk_', 'error');
    updateStatus(false, 'Invalid Groq API key format');
    return;
  }

  await chrome.storage.sync.set({ groqApiKey, groqModel });

  showFeedback('Settings saved successfully.', 'success');
  updateStatus(true, 'Ready — Groq API configured');
  testStatus.textContent = 'Settings saved. Click Test to verify connection.';
}

/** Verify connectivity to Groq. */
async function testConnection() {
  const key = apiKeyInput.value.trim();
  if (!key) {
    showFeedback('Enter your Groq API key first, then test.', 'error');
    return;
  }

  // Save the key first before testing
  await chrome.storage.sync.set({
    groqApiKey: key,
    groqModel:  modelInput.value.trim() || 'llama-3.3-70b-versatile'
  });

  testBtn.classList.add('loading');
  testBtn.textContent = 'Testing…';
  testStatus.textContent = 'Connecting to Groq Cloud…';
  updateStatus(null, 'Testing key…');
  feedback.classList.add('hidden');

  try {
    const result = await chrome.runtime.sendMessage({ action: 'testConnection' });

    if (result?.ok) {
      const topModels = (result.models || []).slice(0, 4).join(', ');
      testStatus.textContent = `Success! Models: ${topModels}${result.models.length > 4 ? '…' : ''}`;
      showFeedback('Groq connection successful.', 'success');
      updateStatus(true, 'Ready — Groq API connected');
    } else {
      const errMsg = result?.error || 'Authentication failed.';
      testStatus.textContent = errMsg;
      showFeedback(`Failed: ${errMsg}`, 'error');
      updateStatus(false, 'Connection failed — check API key');
    }
  } catch (err) {
    testStatus.textContent = err.message;
    showFeedback(`Error: ${err.message}`, 'error');
    updateStatus(false, 'Connection test failed');
  } finally {
    testBtn.classList.remove('loading');
    testBtn.textContent = 'Test';
  }
}

// ── Utilities ─────────────────────────────────────────────────────────────────

/** Highlight matching quick-select pill. */
function syncModelPills(model) {
  modelPills.querySelectorAll('.model-pill').forEach(pill => {
    pill.classList.toggle('active', pill.dataset.model === model);
  });
}

/** Update the status dot. */
function updateStatus(isReady, message) {
  statusDot.classList.remove('inactive', 'checking');
  if (isReady === true)  { /* green default */ }
  if (isReady === false) { statusDot.classList.add('inactive'); }
  if (isReady === null)  { statusDot.classList.add('checking'); }
  statusText.textContent = message || '';
}

/** Show success/error banners. */
function showFeedback(msg, type) {
  feedback.textContent = msg;
  feedback.className   = `feedback ${type}`;
}

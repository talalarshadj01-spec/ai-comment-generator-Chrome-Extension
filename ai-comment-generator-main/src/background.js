// ============================================================
//  background.js — Chrome Service Worker / Message Router
//  AI Reply Generator | Talal Arshad · Chrome Extension Developer
//
//  Pure message router — all API logic lives in api-client.js.
// ============================================================

'use strict';

// Load the Group API client
importScripts('api-client.js');

// ── Message Router ────────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {

  // Generate AI reply for a social-media post
  if (request.action === 'generateReply') {
    ApiGroup.generateReply(request.payload || {})
      .then(reply  => sendResponse({ success: true,  reply }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  // Test connectivity to the configured Group API endpoint
  if (request.action === 'testConnection') {
    ApiGroup.testConnection()
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

});
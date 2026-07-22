// ============================================================
//  api-client.js — Groq API Client
//  AI Reply Generator | Talal Arshad · Chrome Extension Developer
//
//  Uses the Groq Cloud API (OpenAI-compatible format).
//  Endpoint: https://api.groq.com/openai/v1/chat/completions
//  Auth:     Authorization: Bearer gsk_...
// ============================================================

'use strict';

// ── Constants ─────────────────────────────────────────────────────────────────

/** Groq API base URL — OpenAI-compatible. */
const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

// ── Utilities ─────────────────────────────────────────────────────────────────

/**
 * If the AI reply was cut mid-sentence, trim back to the last
 * complete sentence so the reply never reads as truncated.
 * @param {string} text
 * @returns {string}
 */
function ensureComplete(text) {
  if (!text) return text;
  if (/[.!?'"]$/.test(text)) return text;
  const match = text.match(/^([\s\S]*[.!?])/);
  if (match && match[1] && match[1].trim().length > 20) {
    console.warn('[AI Reply] Reply trimmed to last complete sentence.');
    return match[1].trim();
  }
  return text;
}

/**
 * Build the system and user messages from post content + user choices.
 * @param {string} postContent
 * @param {string} tone    'professional' | 'casual' | 'witty'
 * @param {string} length  'short' | 'medium'
 * @param {string} intent  'reply' | 'question' | 'appreciation'
 * @returns {{ systemPrompt: string, userPrompt: string }}
 */
function buildMessages(postContent, tone, length, intent) {
  const toneGuide = {
    professional: `Write in a confident, clear, and thoughtful tone — like a knowledgeable colleague sharing their perspective. No corporate jargon.`,
    casual:       `Write in a relaxed, friendly tone — like texting a smart friend. Contractions are fine. Be warm and a little personal.`,
    witty:        `Write with a sharp, clever edge — light humor or a playful observation. Natural wit, not forced jokes.`
  };

  const intentGuide = {
    reply:        `Share a genuine perspective, insight, or reaction that adds something to the conversation.`,
    question:     `Ask one specific, curious follow-up question that shows you actually read and thought about the post.`,
    appreciation: `Express appreciation for something specific in the post — a real reaction, not generic praise.`
  };

  const lengthGuide = {
    short:  `1–2 sentences maximum. Every sentence must be complete. End with proper punctuation.`,
    medium: `3–4 sentences. Every sentence must be complete. Do not trail off.`
  };

  const openers = [
    'lead with the most interesting or unexpected angle you can find in the post',
    'skip the obvious reaction — find something more specific to respond to',
    'pick one concrete detail from the post and make your reply about that',
    'start from a personal or practical angle that feels real',
    'find the tension or nuance in the post and respond to that'
  ];
  const opener = openers[Math.floor(Math.random() * openers.length)];

  const systemPrompt = `You are someone who reads social media posts carefully and leaves thoughtful, human replies.

Tone: ${toneGuide[tone]   || toneGuide.professional}
Goal: ${intentGuide[intent] || intentGuide.reply}
Length: ${lengthGuide[length] || lengthGuide.short}

Rules:
- Never open with "Great post", "Love this", "So true", or any filler praise
- Never summarise what the post already says
- Write like a real person, not a content strategist
- No hashtags. No emojis unless tone is casual or witty (max one).
- CRITICAL: Every sentence must be complete. Reply must end with . or ! or ?
- Output only the reply itself — nothing else.`;

  const userPrompt = `When writing, ${opener}.

Post:
"""
${postContent}
"""

Reply:`;

  return { systemPrompt, userPrompt };
}

// ── GroqClient ────────────────────────────────────────────────────────────────

/**
 * Handles all calls to the Groq Cloud API.
 */
const GroqClient = {
  /**
   * Generate a reply using Groq's chat completions endpoint.
   * @param {string} postContent
   * @param {string} tone
   * @param {string} length
   * @param {string} intent
   * @param {object} settings  { groqApiKey, groqModel }
   * @returns {Promise<string>}
   */
  async generateReply(postContent, tone, length, intent, settings) {
    const apiKey = (settings.groqApiKey || '').trim();
    const model  = (settings.groqModel  || 'llama-3.3-70b-versatile').trim();

    if (!apiKey) {
      throw new Error('No Groq API key found. Open the extension popup and enter your key.');
    }

    if (!apiKey.startsWith('gsk_')) {
      throw new Error('This does not look like a valid Groq API key (should start with gsk_).');
    }

    const { systemPrompt, userPrompt } = buildMessages(postContent, tone, length, intent);
    const maxTokens = length === 'short' ? 200 : 450;

    let response;
    try {
      response = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user',   content: userPrompt   }
          ],
          max_tokens:  maxTokens,
          temperature: 0.9,
          top_p:       0.92,
          stream:      false
        })
      });
    } catch (networkErr) {
      throw new Error(`Cannot reach Groq API. Check your internet connection. (${networkErr.message})`);
    }

    if (!response.ok) {
      let errMsg = `Groq API error: ${response.status}`;
      try {
        const errData = await response.json();
        errMsg = errData?.error?.message || errMsg;
      } catch (_) {}
      throw new Error(errMsg);
    }

    const data = await response.json();

    // Groq reports usage info — log it for debugging
    if (data?.usage) {
      console.log('[AI Reply] Groq usage:', data.usage);
    }

    const text = data?.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error('Groq returned an empty reply. Try a different model or prompt.');
    }

    return ensureComplete(text.trim());
  },

  /**
   * List models available on Groq to verify the API key is valid.
   * @param {string} apiKey
   * @returns {Promise<{ ok: boolean, models?: string[], error?: string }>}
   */
  async testKey(apiKey) {
    const key = (apiKey || '').trim();
    if (!key) return { ok: false, error: 'No API key provided.' };

    try {
      const response = await fetch(`${GROQ_BASE_URL}/models`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${key}` }
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        return { ok: false, error: errData?.error?.message || `HTTP ${response.status}` };
      }

      const data   = await response.json();
      const models = (data?.data || [])
        .map(m => m.id)
        .filter(id => !id.includes('whisper') && !id.includes('tts')) // filter non-text models
        .sort();

      return { ok: true, models };
    } catch (err) {
      return { ok: false, error: `Network error: ${err.message}` };
    }
  }
};

// ── ApiGroup (Facade) ─────────────────────────────────────────────────────────

/**
 * Entry-point called by background.js. Reads settings from
 * chrome.storage.sync and delegates to GroqClient.
 */
const ApiGroup = {
  /** Generate an AI reply for a social-media post. */
  async generateReply({ postContent, tone, length, intent }) {
    const settings = await chrome.storage.sync.get({
      groqApiKey: '',
      groqModel:  'llama-3.3-70b-versatile'
    });
    return GroqClient.generateReply(postContent, tone, length, intent, settings);
  },

  /** Test the stored Groq API key and return available models. */
  async testConnection() {
    const { groqApiKey } = await chrome.storage.sync.get({ groqApiKey: '' });
    return GroqClient.testKey(groqApiKey);
  }
};

(function startBridge() {
  'use strict';

  if (globalThis.__YASAudioSwitchBridgeLoaded) return;
  globalThis.__YASAudioSwitchBridgeLoaded = true;

  const CHANNEL = 'yt-audio-switch:v1';
  const STORAGE_KEY = 'preferredLanguage';

  let lastState = null;
  let preferredLanguage = null;
  let configRequest = 0;

  function normalizeCode(value) {
    return String(value == null ? '' : value).trim().replace(/_/g, '-').toLowerCase();
  }

  // Мост намеренно самодостаточен и не использует общие файлы из MAIN-мира:
  // так он не зависит от порядка и особенностей внедрения скриптов в миры.
  // Поэтому свёртка языка браузера здесь продублирована минимальным кодом.
  function browserLanguage() {
    let locale = '';
    try {
      locale = chrome.i18n.getUILanguage();
    } catch (_) {}
    const raw = normalizeCode(locale || navigator.language || 'en');
    const parts = raw.split('-').filter(Boolean);
    let base = parts[0] || 'en';
    if (base === 'in') base = 'id';
    if (base === 'iw') base = 'he';
    if (base === 'nb' || base === 'nn') base = 'no';
    if (base === 'zh') {
      return parts.some((part) => ['hant', 'tw', 'hk', 'mo', 'cht'].includes(part))
        ? 'zh-hant'
        : 'zh-hans';
    }
    return base;
  }

  function postToPage(type, extra) {
    window.postMessage(
      Object.assign({ channel: CHANNEL, source: 'bridge', type }, extra || {}),
      '*'
    );
  }

  async function readPreference() {
    try {
      const stored = await chrome.storage.local.get(STORAGE_KEY);
      const value = stored && stored[STORAGE_KEY];
      if (typeof value === 'string') {
        const normalized = normalizeCode(value);
        if (normalized) return normalized;
      }
    } catch (_) {
      // Если хранилище недоступно, расширение всё равно работает с языком браузера.
    }
    return browserLanguage();
  }

  async function sendConfig() {
    const request = ++configRequest;
    const language = await readPreference();
    if (request !== configRequest) return;
    preferredLanguage = language;
    postToPage('CONFIG', { lang: language });
  }

  function sanitizeText(value, limit) {
    return typeof value === 'string' ? value.slice(0, limit || 200) : '';
  }

  function sanitizeState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const allowedStatus = new Set(['idle', 'loading', 'unavailable', 'available', 'active', 'switching']);
    const status = allowedStatus.has(raw.status) ? raw.status : 'loading';
    const tracks = [];
    if (Array.isArray(raw.tracks)) {
      for (const item of raw.tracks.slice(0, 80)) {
        if (!item || typeof item !== 'object' || typeof item.id !== 'string') continue;
        tracks.push({
          id: sanitizeText(item.id, 80),
          code: sanitizeText(item.code, 32),
          name: sanitizeText(item.name, 160),
          isOriginal: Boolean(item.isOriginal),
          isAutoDubbed: Boolean(item.isAutoDubbed),
          target: Boolean(item.target),
          active: Boolean(item.active),
        });
      }
    }
    return {
      status,
      reason: typeof raw.reason === 'string' ? sanitizeText(raw.reason, 40) : null,
      preferred: sanitizeText(raw.preferred, 32),
      preferredName: sanitizeText(raw.preferredName, 100),
      preferredShort: sanitizeText(raw.preferredShort, 8),
      targetTrackId: raw.targetTrackId ? sanitizeText(raw.targetTrackId, 80) : null,
      activeTrackId: raw.activeTrackId ? sanitizeText(raw.activeTrackId, 80) : null,
      activeTrackName: raw.activeTrackName ? sanitizeText(raw.activeTrackName, 160) : null,
      tracks,
      videoId: sanitizeText(raw.videoId, 32),
      title: sanitizeText(raw.title, 240),
    };
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const message = event.data;
    if (!message || message.channel !== CHANNEL || message.source !== 'page') return;
    if (message.type === 'READY' || message.type === 'REQUEST_CONFIG') {
      sendConfig();
      return;
    }
    if (message.type === 'STATE') {
      lastState = sanitizeState(message.state);
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return undefined;
    if (message.type === 'YAS_GET_STATE') {
      sendResponse({
        ok: true,
        state: lastState,
        preferredLanguage,
      });
      return undefined;
    }
    if (message.type === 'YAS_GET_PREFERENCE') {
      sendResponse({ ok: true, preferredLanguage });
      return undefined;
    }
    return undefined;
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && Object.prototype.hasOwnProperty.call(changes, STORAGE_KEY)) {
      lastState = null;
      sendConfig();
    }
  });

  window.addEventListener('pageshow', () => {
    postToPage('PING');
    sendConfig();
  });

  // Первый CONFIG отправляем сразу; page.js также пришлёт READY, когда будет готов.
  sendConfig();
})();

(function startBridge() {
  'use strict';

  if (globalThis.__YASAudioSwitchBridgeLoaded) return;
  globalThis.__YASAudioSwitchBridgeLoaded = true;

  const CHANNEL = 'yt-audio-switch:v2';
  const LANGUAGE_KEY = 'preferredLanguage';
  const AUTO_ENABLE_KEY = 'autoEnable';
  const SHOW_FLAGS_KEY = 'showFlags';
  const UI_LANGUAGE_KEY = 'uiLanguage';
  const PLAYBACK_RATE_KEY = 'playbackRate';
  const SHOW_SPEED_KEY = 'showSpeed';
  const SHOW_QUALITY_KEY = 'showQuality';
  const SHOW_SOUND_KEY = 'showSound';
  const UI_LANGUAGES = new Set(['en', 'ru', 'es', 'fr', 'de', 'zh', 'ar']);

  let lastState = null;
  let preferredLanguage = null;
  let autoEnable = false;
  let showFlags = true;
  let uiLanguage = 'en';
  let playbackRate = null;
  let showSpeed = true;
  let showQuality = false;
  let showSound = true;
  let configRequest = 0;

  function normalizeCode(value) {
    return String(value == null ? '' : value).trim().replace(/_/g, '-').toLowerCase();
  }

  function isValidCode(value) {
    return /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(value);
  }

  function normalizeUiLanguage(value) {
    const code = normalizeCode(value).split('-')[0];
    return UI_LANGUAGES.has(code) ? code : 'en';
  }

  function normalizePlaybackRate(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    const clamped = Math.min(2, Math.max(0.25, value));
    return Math.round(clamped * 20) / 20;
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

  async function readConfig() {
    let language = browserLanguage();
    let auto = false;
    let flags = true;
    let ui = 'en';
    let rate = null;
    let speed = true;
    let quality = false;
    let sound = true;
    try {
      const stored = await chrome.storage.local.get([
        LANGUAGE_KEY, AUTO_ENABLE_KEY, SHOW_FLAGS_KEY, UI_LANGUAGE_KEY, PLAYBACK_RATE_KEY,
        SHOW_SPEED_KEY, SHOW_QUALITY_KEY, SHOW_SOUND_KEY,
      ]);
      const languageValue = stored && stored[LANGUAGE_KEY];
      if (typeof languageValue === 'string') {
        const normalized = normalizeCode(languageValue);
        if (isValidCode(normalized)) language = normalized;
      }
      auto = Boolean(stored && stored[AUTO_ENABLE_KEY]);
      if (stored && typeof stored[SHOW_FLAGS_KEY] === 'boolean') flags = stored[SHOW_FLAGS_KEY];
      if (stored) ui = normalizeUiLanguage(stored[UI_LANGUAGE_KEY]);
      if (stored) rate = normalizePlaybackRate(stored[PLAYBACK_RATE_KEY]);
      if (stored && typeof stored[SHOW_SPEED_KEY] === 'boolean') speed = stored[SHOW_SPEED_KEY];
      if (stored && typeof stored[SHOW_QUALITY_KEY] === 'boolean') quality = stored[SHOW_QUALITY_KEY];
      if (stored && typeof stored[SHOW_SOUND_KEY] === 'boolean') sound = stored[SHOW_SOUND_KEY];
    } catch (_) {
      // Если хранилище недоступно, работаем с языком браузера и выключенным автозапуском.
    }
    return {
      language, autoEnable: auto, showFlags: flags, uiLanguage: ui, playbackRate: rate,
      showSpeed: speed, showQuality: quality, showSound: sound,
    };
  }

  async function sendConfig() {
    const request = ++configRequest;
    const config = await readConfig();
    if (request !== configRequest) return;
    preferredLanguage = config.language;
    autoEnable = config.autoEnable;
    showFlags = config.showFlags;
    uiLanguage = config.uiLanguage;
    playbackRate = config.playbackRate;
    showSpeed = config.showSpeed;
    showQuality = config.showQuality;
    showSound = config.showSound;
    postToPage('CONFIG', {
      lang: config.language,
      autoEnable: config.autoEnable,
      showFlags: config.showFlags,
      uiLanguage: config.uiLanguage,
      playbackRate: config.playbackRate,
      showSpeed: config.showSpeed,
      showQuality: config.showQuality,
      showSound: config.showSound,
    });
  }

  async function saveLanguage(value) {
    const language = normalizeCode(value);
    if (!isValidCode(language)) return;
    try {
      await chrome.storage.local.set({ [LANGUAGE_KEY]: language });
    } catch (_) {}
  }

  async function saveAutoEnable(value) {
    try {
      await chrome.storage.local.set({ [AUTO_ENABLE_KEY]: Boolean(value) });
    } catch (_) {}
  }

  async function saveShowFlags(value) {
    try {
      await chrome.storage.local.set({ [SHOW_FLAGS_KEY]: Boolean(value) });
    } catch (_) {}
  }

  async function saveUiLanguage(value) {
    const normalized = normalizeUiLanguage(value);
    try {
      await chrome.storage.local.set({ [UI_LANGUAGE_KEY]: normalized });
    } catch (_) {}
  }

  async function savePlaybackRate(value) {
    const normalized = normalizePlaybackRate(value);
    if (normalized === null) return;
    try {
      await chrome.storage.local.set({ [PLAYBACK_RATE_KEY]: normalized });
    } catch (_) {}
  }

  async function saveVisibility(key, value) {
    try {
      await chrome.storage.local.set({ [key]: Boolean(value) });
    } catch (_) {}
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
      autoEnable: Boolean(raw.autoEnable),
      showFlags: raw.showFlags !== false,
      targetTrackId: raw.targetTrackId ? sanitizeText(raw.targetTrackId, 80) : null,
      activeTrackId: raw.activeTrackId ? sanitizeText(raw.activeTrackId, 80) : null,
      activeTrackName: raw.activeTrackName ? sanitizeText(raw.activeTrackName, 160) : null,
      originalTrackId: raw.originalTrackId ? sanitizeText(raw.originalTrackId, 80) : null,
      originalTrackName: raw.originalTrackName ? sanitizeText(raw.originalTrackName, 160) : null,
      originalTrackCode: raw.originalTrackCode ? sanitizeText(raw.originalTrackCode, 32) : null,
      activeTrackCode: raw.activeTrackCode ? sanitizeText(raw.activeTrackCode, 32) : null,
      tracks,
      videoId: sanitizeText(raw.videoId, 32),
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
      return;
    }
    if (message.type === 'SET_LANGUAGE') {
      saveLanguage(message.lang);
      return;
    }
    if (message.type === 'SET_AUTO_ENABLE') {
      saveAutoEnable(message.value);
      return;
    }
    if (message.type === 'SET_SHOW_FLAGS') {
      saveShowFlags(message.value);
      return;
    }
    if (message.type === 'SET_UI_LANGUAGE') {
      saveUiLanguage(message.value);
      return;
    }
    if (message.type === 'SET_PLAYBACK_RATE') {
      savePlaybackRate(message.value);
      return;
    }
    if (message.type === 'SET_SHOW_SPEED') {
      saveVisibility(SHOW_SPEED_KEY, message.value);
      return;
    }
    if (message.type === 'SET_SHOW_QUALITY') {
      saveVisibility(SHOW_QUALITY_KEY, message.value);
      return;
    }
    if (message.type === 'SET_SHOW_SOUND') {
      saveVisibility(SHOW_SOUND_KEY, message.value);
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return undefined;
    if (message.type === 'YAS_GET_STATE') {
      sendResponse({
        ok: true,
        state: lastState,
        preferredLanguage,
        autoEnable,
        showFlags,
        uiLanguage,
        playbackRate,
        showSpeed,
        showQuality,
        showSound,
      });
      return undefined;
    }
    if (message.type === 'YAS_GET_PREFERENCE') {
      sendResponse({
        ok: true, preferredLanguage, autoEnable, showFlags, uiLanguage, playbackRate,
        showSpeed, showQuality, showSound,
      });
      return undefined;
    }
    return undefined;
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (Object.prototype.hasOwnProperty.call(changes, LANGUAGE_KEY)
      || Object.prototype.hasOwnProperty.call(changes, AUTO_ENABLE_KEY)
      || Object.prototype.hasOwnProperty.call(changes, SHOW_FLAGS_KEY)
      || Object.prototype.hasOwnProperty.call(changes, UI_LANGUAGE_KEY)
      || Object.prototype.hasOwnProperty.call(changes, PLAYBACK_RATE_KEY)
      || Object.prototype.hasOwnProperty.call(changes, SHOW_SPEED_KEY)
      || Object.prototype.hasOwnProperty.call(changes, SHOW_QUALITY_KEY)
      || Object.prototype.hasOwnProperty.call(changes, SHOW_SOUND_KEY)) {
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

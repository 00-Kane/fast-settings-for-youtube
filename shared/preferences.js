// Used only in the isolated content script and the extension popup.
(() => {
  'use strict';
  // Chromium may load a given script path only in the first content world.
  // Keep locale resolution self-contained in the isolated world and popup.
  const SUPPORTED = ['en', 'ru', 'es', 'fr', 'de', 'zh', 'ar'];
  const DEFAULT = 'en';
  const normalizeCode = value => String(value || '').trim().toLowerCase().replace(/_/g, '-');

  function getDefaultLanguage(locale) {
    const raw = normalizeCode(locale);
    if (!raw) return 'en';
    const parts = raw.split('-').filter(Boolean);
    let base = parts[0] || 'en';
    if (base === 'in') base = 'id';       // legacy Indonesian code
    if (base === 'iw') base = 'he';       // legacy Hebrew code
    if (base === 'nb' || base === 'nn') base = 'no';
    if (base === 'zh') {
      const traditional = parts.some((part) => ['hant', 'tw', 'hk', 'mo', 'cht'].includes(part));
      return traditional ? 'zh-hant' : 'zh-hans';
    }
    return base;
  }

  function resolve(stored = {}) {
    const locales = [Intl.DateTimeFormat().resolvedOptions().locale, chrome.i18n.getUILanguage(),
      ...navigator.languages, navigator.language].filter(Boolean).map(getDefaultLanguage);
    const systemAudio = locales[0] || 'en';
    const systemUI = locales.map(code => code.split('-')[0]).find(code => SUPPORTED.includes(code)) || DEFAULT;
    const manualUI = SUPPORTED.includes(stored.uiLanguage);
    const code = normalizeCode(stored.preferredLanguage);
    const manualAudio = code !== 'und' && /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(code);
    return {
      ui: manualUI ? stored.uiLanguage : systemUI,
      audio: manualAudio ? code : systemAudio,
      manualUI, manualAudio, systemAudio,
    };
  }

  globalThis.YASPreferences = Object.freeze({ resolve });
})();

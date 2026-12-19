(function startPopup() {
  'use strict';

  const I18N = globalThis.YASI18n;
  if (!I18N) return;

  function applyLanguage(raw) {
    const language = I18N.normalize(raw);
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    for (const node of document.querySelectorAll('[data-i18n]')) {
      node.textContent = I18N.translate(language, node.dataset.i18n);
    }
    const preview = document.getElementById('preview-image');
    if (preview) preview.alt = I18N.translate(language, 'popup.simple.alt');
    document.title = 'Fast Settings for YouTube';
  }

  async function init() {
    // English is the international default. A language explicitly chosen in
    // the player settings is respected; the browser locale alone never
    // overrides the default.
    let language = I18N.DEFAULT;
    try {
      const stored = await chrome.storage.local.get(['uiLanguage']);
      if (stored && typeof stored.uiLanguage === 'string') language = I18N.normalize(stored.uiLanguage);
    } catch (_) {
      // The browser-language fallback is already applied below.
    }
    applyLanguage(language);
  }

  init();
})();

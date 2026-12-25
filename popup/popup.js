(() => {
  'use strict';
  const i18n = globalThis.YASI18n;
  const languages = globalThis.YASLanguages;
  const byId = id => document.getElementById(id);
  const trigger = byId('languages');
  const keyboard = byId('keyboard');
  const shortcuts = byId('shortcuts');
  const settings = byId('settings');
  const picker = byId('picker');
  const search = byId('search');
  const results = byId('results');
  let prefs;
  const t = key => i18n.translate(prefs.ui, key);
  const native = code => languages.getLanguageInfo(code).nativeName;

  function view(name) {
    settings.hidden = name !== 'settings';
    picker.hidden = name !== 'picker';
    shortcuts.hidden = name !== 'shortcuts';
    byId('guide').hidden = !picker.hidden || !shortcuts.hidden;
    keyboard.setAttribute('aria-expanded', String(!shortcuts.hidden));
    if (shortcuts.hidden) YASShortcutPanel.cancel();
    trigger.setAttribute('aria-expanded', String(!settings.hidden));
  }

  function option(code, label, current, key) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.code = code;
    button.setAttribute('aria-pressed', String(code === current));
    button.onclick = async () => {
      if (code === 'auto') await chrome.storage.local.remove(key);
      else await chrome.storage.local.set({ [key]: code });
      await refresh();
      view('guide');
      trigger.focus();
    };
    return button;
  }

  function showResults() {
    const query = search.value.toLowerCase().trim();
    const current = prefs.manualAudio ? prefs.audio : 'auto';
    const codes = new Set(languages.LANGUAGES.map(item => item.code));
    codes.add(prefs.audio);
    const rows = [];
    const auto = t('page.quality.auto') + ' · ' + native(prefs.systemAudio);
    if (!query || auto.toLowerCase().includes(query) || 'auto'.includes(query)) {
      rows.push(option('auto', auto, current, 'preferredLanguage'));
    }
    for (const code of codes) {
      const meta = languages.getLanguageInfo(code);
      const names = [code, meta.name, meta.nativeName, languages.getDisplayName(code, prefs.ui)];
      if (query && !names.some(name => name.toLowerCase().includes(query))) continue;
      const row = option(code, meta.nativeName, current, 'preferredLanguage');
      row.lang = code;
      rows.push(row);
    }
    results.replaceChildren(...rows);
    if (!rows.length) results.textContent = t('popup.audio.empty');
    results.scrollTop = 0;
  }

  async function refresh() {
    const stored = await chrome.storage.local.get(['uiLanguage', 'preferredLanguage', 'hotkeys']);
    prefs = globalThis.YASPreferences.resolve(stored);
    document.documentElement.lang = prefs.ui;
    document.documentElement.dir = prefs.ui === 'ar' ? 'rtl' : 'ltr';
    for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
    YASShortcutPanel.refresh(prefs, stored.hotkeys);
    byId('preview-image').alt = t('popup.simple.alt');
    const previewCode = byId('preview-code');
    previewCode.textContent = languages.getLanguageInfo(prefs.audio).short;
    previewCode.setAttribute('font-size', previewCode.textContent.length > 2 ? '19' : '27');
    trigger.title = t('popup.languages');
    trigger.setAttribute('aria-label', trigger.title);
    trigger.querySelector('b').textContent = prefs.ui.toUpperCase();
    const current = prefs.manualUI ? prefs.ui : 'auto';
    const codes = [option('auto', t('page.quality.auto'), current, 'uiLanguage')];
    for (const { code, label, short } of i18n.UI_LANGUAGES) {
      const button = option(code, short, current, 'uiLanguage');
      button.title = label;
      button.setAttribute('aria-label', label);
      codes.push(button);
    }
    byId('codes').replaceChildren(...codes);
    byId('choice').textContent = (prefs.manualAudio ? '' : t('page.quality.auto') + ' · ') + native(prefs.audio);
    search.placeholder = t('popup.audio.search');
    search.setAttribute('aria-label', search.placeholder);
    if (!picker.hidden) showResults();
  }

  trigger.onclick = () => view(settings.hidden ? 'settings' : 'guide');
  function done() {
    view('guide');
    keyboard.focus();
  }
  keyboard.onclick = () => shortcuts.hidden ? view('shortcuts') : done();
  byId('open-keys').onclick = () => {
    view('shortcuts');
    byId('enable-keys').focus({ preventScroll: true });
  };
  byId('done-keys').onclick = done;
  byId('audio').onclick = () => {
    view('picker');
    search.value = '';
    showResults();
    search.focus();
  };
  byId('back').onclick = () => {
    view('settings');
    byId('audio').focus();
  };
  byId('guide').onclick = event => {
    if (!event.target.closest('button')) view('guide');
  };
  search.oninput = showResults;
  document.addEventListener('keydown', event => {
    if (!shortcuts.hidden) return YASShortcutPanel.keydown(event, done);
    if (event.key === 'Escape' && (!settings.hidden || !picker.hidden)) {
      event.preventDefault();
      if (!picker.hidden) byId('back').click();
      else { view('guide'); trigger.focus(); }
    } else if (!picker.hidden && event.target === search && event.key === 'ArrowDown') {
      event.preventDefault();
      results.querySelector('button')?.focus();
    } else if (!picker.hidden && event.target === search && event.key === 'Enter') {
      event.preventDefault();
      results.querySelector('button')?.click();
    }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes.uiLanguage || changes.preferredLanguage)) refresh();
  });
  window.addEventListener('languagechange', refresh);
  refresh();
})();

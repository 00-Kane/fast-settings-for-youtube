(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const { defaults, resolve, read, match, label } = YASHotkeys;
  const toggle = byId('enable-keys');
  const quality = byId('test-quality');
  const options = byId('test-options');
  const note = byId('key-note');
  const buttons = new Map();
  let config = resolve();
  let editing = null;
  let locale = 'en';
  let audio = 'en';
  let translated = false;
  let speed = 20;
  let resolution = '1080p';
  const t = (key, params) => YASI18n.translate(locale, key, params);

  function hint(text = '', error = false) {
    note.textContent = text;
    note.classList.toggle('error', error);
  }

  function closeOptions(focus = false) {
    options.hidden = true;
    quality.setAttribute('aria-expanded', 'false');
    if (focus) quality.focus({ preventScroll: true });
  }

  function renderPlayer() {
    const original = audio === 'en' ? 'es' : 'en';
    const language = YASLanguages.getDisplayName(translated ? audio : original, locale);
    byId('test-status').textContent = t(translated ? 'keys.dubbed' : 'page.track.originalTag') + ' · ' + language;
    byId('test-speed').textContent = (speed / 20).toLocaleString(locale) + '×';
    byId('test-audio').textContent = (translated ? '✓　' : '▥　') + YASLanguages.getLanguageInfo(audio).short;
    quality.textContent = resolution === 'auto' ? t('page.quality.auto') : resolution;
    options.firstElementChild.textContent = t('page.quality.auto');
  }

  function render() {
    toggle.setAttribute('aria-checked', String(config.enabled));
    for (const [action, button] of buttons) {
      const code = config.keys[action];
      button.setAttribute('aria-pressed', String(editing === action));
      button.dir = editing === action || !code ? 'auto' : 'ltr';
      if (editing === action) button.textContent = t('keys.press');
      else if (!code) button.textContent = t('keys.assign');
      else {
        const alt = document.createElement('kbd');
        const key = document.createElement('kbd');
        alt.textContent = 'Alt';
        key.textContent = label(code);
        button.replaceChildren(alt, '+', key);
      }
    }
    hint(editing ? t('keys.editing') : '');
  }

  function cancel() {
    editing = null;
    closeOptions();
    render();
  }

  async function save(next) {
    const previous = config;
    config = next;
    cancel();
    try {
      await chrome.storage.local.set({ hotkeys: next });
      return true;
    } catch {
      if (config === next) {
        config = previous;
        render();
        hint(t('keys.error'), true);
      }
      return false;
    }
  }

  for (const action of Object.keys(defaults)) {
    const row = document.createElement('div');
    row.className = 'keys-line';
    const name = document.createElement('span');
    name.dataset.i18n = 'keys.' + action;
    name.id = 'label-' + action;
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'key-' + action;
    button.setAttribute('aria-labelledby', name.id + ' ' + button.id);
    button.onclick = () => {
      closeOptions();
      editing = editing === action ? null : action;
      render();
    };
    button.onblur = () => {
      if (editing === action) cancel();
    };
    buttons.set(action, button);
    row.append(name, button);
    byId('bindings').append(row);
  }

  toggle.onclick = () => save({ ...config, enabled: !config.enabled });
  byId('reset-keys').onclick = async () => {
    if (await save({ enabled: config.enabled, keys: { ...defaults } })) hint(t('keys.restored'));
  };

  for (const value of ['auto', '1080p', '720p', '480p', '360p']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = value;
    button.dataset.value = value;
    button.onclick = () => {
      resolution = value;
      renderPlayer();
      closeOptions(true);
    };
    options.append(button);
  }
  quality.onclick = () => {
    cancel();
    options.hidden = false;
    quality.setAttribute('aria-expanded', 'true');
    options.querySelector('[data-value="' + resolution + '"]').focus();
  };
  options.onfocusout = event => {
    if (!options.contains(event.relatedTarget)) closeOptions();
  };

  function record(event) {
    if (event.key === 'Tab') return;
    event.preventDefault();
    if (event.repeat || ['Shift', 'Alt', 'Control', 'Meta', 'AltGraph'].includes(event.key)) return;
    if (event.key === 'Escape') return cancel();
    const clear = !event.altKey && !event.metaKey && !event.shiftKey && !event.ctrlKey
      && ['Backspace', 'Delete'].includes(event.key);
    const code = clear ? null : read(event);
    if (!clear && !code) return hint(t('keys.invalid'), true);
    const used = code && Object.keys(defaults).find(id => id !== editing && config.keys[id] === code);
    if (used) return hint(t('keys.duplicate', { name: t('keys.' + used) }), true);
    save({ ...config, keys: { ...config.keys, [editing]: code } });
  }

  function keydown(event, done) {
    if (event.isComposing) return;
    if (editing) return record(event);
    if (event.key === 'Escape') {
      event.preventDefault();
      return options.hidden ? done() : closeOptions(true);
    }
    if (!options.hidden && /^Arrow(Up|Down|Left|Right)$/.test(event.key)) {
      event.preventDefault();
      const list = [...options.children];
      const direction = ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1;
      list[(list.indexOf(document.activeElement) + list.length + direction) % list.length].focus();
      return;
    }
    const action = match(config, event);
    if (!action) return;
    event.preventDefault();
    if (event.repeat && (action === 'quality' || action === 'audio')) return;
    if (action === 'quality') return options.hidden ? quality.click() : closeOptions(true);
    if (!options.hidden) closeOptions(true);
    if (action === 'audio') translated = !translated;
    else speed = Math.max(5, Math.min(40, speed + (action === 'faster' ? 1 : -1)));
    renderPlayer();
  }

  function refresh(prefs, stored) {
    locale = prefs.ui;
    audio = prefs.audio;
    config = resolve(stored);
    byId('keyboard').title = t('keys.title');
    byId('keyboard').setAttribute('aria-label', t('keys.title'));
    render();
    renderPlayer();
  }

  globalThis.YASShortcutPanel = { refresh, cancel, keydown };
})();

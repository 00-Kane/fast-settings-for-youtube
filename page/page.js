(function startPage() {
  'use strict';

  if (globalThis.__YASAudioSwitchPageLoaded) return;
  globalThis.__YASAudioSwitchPageLoaded = true;

  const LANGS = globalThis.YASLanguages;
  const CORE = globalThis.YASCore;
  if (!LANGS || !CORE) return;

  const CHANNEL = 'yt-audio-switch:v2';
  const PANEL_ID = 'yas-audio-panel';
  const POLL_INTERVAL_MS = 600;
  const NO_DATA_GRACE_MS = 7000;
  const SWITCH_CONFIRM_TIMEOUT_MS = 3500;

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const MARK_ICON_SPECS = Object.freeze({
    available: {
      viewBox: '0 0 12 12',
      width: '11',
      height: '11',
      children: [
        { tag: 'path', attrs: { d: 'M3.4 2.3a.7.7 0 0 1 1.05-.6l5.2 3.7a.7.7 0 0 1 0 1.2l-5.2 3.7A.7.7 0 0 1 3.4 9.7V2.3Z', fill: 'currentColor' } },
      ],
    },
    active: {
      viewBox: '0 0 12 12',
      width: '11',
      height: '11',
      children: [
        { tag: 'path', attrs: { d: 'M2.2 6.3 4.8 8.8 9.8 3.3', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } },
      ],
    },
    unavailable: {
      viewBox: '0 0 12 12',
      width: '11',
      height: '11',
      children: [
        { tag: 'rect', attrs: { x: '2.4', y: '5.3', width: '7.2', height: '5.2', rx: '1.4', fill: 'currentColor' } },
        { tag: 'path', attrs: { d: 'M4.1 5.3V4a1.9 1.9 0 0 1 3.8 0v1.3', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.4' } },
      ],
    },
  });

  const UI_ICON_SPECS = Object.freeze({
    gear: {
      viewBox: '0 0 24 24',
      width: '18',
      height: '18',
      children: [
        { tag: 'path', attrs: { d: 'M19.14 12.94a7.43 7.43 0 0 0 .05-.94 7.43 7.43 0 0 0-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.03 7.03 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.59.24-1.13.56-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.16a.5.5 0 0 0 .12.64l2.03 1.58c-.03.31-.05.62-.05.94s.02.63.05.94L2.83 13.84a.5.5 0 0 0-.12.64l1.92 3.32c.13.23.4.3.6.22l2.39-.96c.5.38 1.04.7 1.63.94l.36 2.54c.04.24.25.42.5.42h3.84c.25 0 .46-.18.5-.42l.36-2.54c.59-.24 1.13-.56 1.63-.94l2.39.96c.23.09.48 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z', fill: 'currentColor' } },
      ],
    },
    chevron: {
      viewBox: '0 0 12 12',
      width: '12',
      height: '12',
      children: [
        { tag: 'path', attrs: { d: 'M2.4 4.3 6 7.9l3.6-3.6', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } },
      ],
    },
    check: {
      viewBox: '0 0 16 16',
      width: '14',
      height: '14',
      children: [
        { tag: 'path', attrs: { d: 'M3 8.4 6.4 11.8 13 4.8', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } },
      ],
    },
    back: {
      viewBox: '0 0 16 16',
      width: '16',
      height: '16',
      children: [
        { tag: 'path', attrs: { d: 'M9.8 3.2 5 8l4.8 4.8', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } },
      ],
    },
  });

  let preferredCode = LANGS.getDefaultLanguage(navigator.language || 'en');
  let autoEnable = false;
  let configReceived = false;
  let switching = false;

  let lastHref = location.href;
  let navigationAt = Date.now();
  let autoAppliedFor = '';

  let controlEl = null;
  let toggleBtn = null;
  let arrowBtn = null;
  let controlHost = null;

  let panelEl = null;
  let panelPlayer = null;
  let panelOpen = false;
  let panelView = 'languages';
  let panelAutoInput = null;
  let panelAutoState = null;

  let toastEl = null;
  let toastTimer = 0;

  let lastState = null;
  let lastTargetRaw = null;
  let lastOriginalRaw = null;
  let lastPostedKey = '';
  let pollTimer = 0;

  function post(message) {
    window.postMessage(
      Object.assign({ channel: CHANNEL, source: 'page' }, message),
      '*'
    );
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function stopEvents(event) {
    event.stopPropagation();
  }

  function createEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function createSvgFromSpec(spec) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', spec.viewBox);
    svg.setAttribute('width', spec.width);
    svg.setAttribute('height', spec.height);
    svg.setAttribute('aria-hidden', 'true');
    for (const childSpec of spec.children) {
      const node = document.createElementNS(SVG_NS, childSpec.tag);
      for (const [name, value] of Object.entries(childSpec.attrs)) node.setAttribute(name, value);
      svg.appendChild(node);
    }
    return svg;
  }

  function createUiIcon(name) {
    const spec = UI_ICON_SPECS[name];
    return spec ? createSvgFromSpec(spec) : null;
  }

  function createMarkIcon(kind) {
    if (kind === 'loading') {
      const spinner = createEl('span', 'yas-btn__spinner');
      spinner.setAttribute('aria-hidden', 'true');
      return spinner;
    }
    const spec = MARK_ICON_SPECS[kind];
    return spec ? createSvgFromSpec(spec) : null;
  }

  function getVideoIdFromUrl() {
    try {
      const url = new URL(location.href);
      if (url.pathname === '/watch') return url.searchParams.get('v') || '';
      const match = url.pathname.match(/^\/(?:embed|live)\/([^/?#]+)/);
      return match ? match[1] : '';
    } catch (_) {
      return '';
    }
  }

  function autoKey(videoId, code) {
    return `${videoId || ''}|${code || ''}`;
  }

  function isAdPlaying(player) {
    try {
      return Boolean(player && player.classList.contains('ad-showing'));
    } catch (_) {
      return false;
    }
  }

  function emptyState(status, reason, videoId) {
    const meta = LANGS.getLanguageInfo(preferredCode);
    return {
      status,
      reason: reason || null,
      preferred: preferredCode,
      preferredName: meta.name,
      preferredShort: meta.short,
      autoEnable,
      targetTrackId: null,
      activeTrackId: null,
      activeTrackName: null,
      originalTrackId: null,
      originalTrackName: null,
      tracks: [],
      videoId: videoId || '',
    };
  }

  function tooltipForState(state) {
    const name = state.preferredName
      || LANGS.getLanguageInfo(state.preferred || preferredCode).name;
    if (state.status === 'loading') return 'Проверяем доступные переводы…';
    if (state.status === 'switching') return 'Переключаем звуковую дорожку…';
    if (state.status === 'active') return 'Выключить перевод и вернуть оригинал';
    if (state.status === 'available') return `Включить перевод на «${name}»`;
    if (state.reason === 'no-data') {
      return 'Не удалось проверить доступные переводы. Обновите страницу.';
    }
    return `Перевод на «${name}» недоступен для этого видео`;
  }

  function createControlGroup() {
    const group = createEl('span', 'yas-control');
    group.dataset.yasState = 'loading';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Перевод звука YouTube');

    const btn = createEl('button', 'ytp-button yas-btn');
    btn.type = 'button';
    btn.dataset.yasState = 'loading';
    btn.disabled = true;
    btn.title = 'Проверяем доступные переводы…';
    btn.setAttribute('aria-label', btn.title);

    // Только DOM API, без строковой HTML-разметки: YouTube включает
    // Trusted Types (require-trusted-types-for 'script'), и такие присваивания
    // в MAIN-мире были бы заблокированы.
    const wave = createEl('span', 'yas-btn__wave');
    for (let index = 0; index < 4; index += 1) wave.appendChild(document.createElement('i'));
    const code = createEl('span', 'yas-btn__code');
    const mark = createEl('span', 'yas-btn__mark');
    btn.appendChild(wave);
    btn.appendChild(code);
    btn.appendChild(mark);

    btn.addEventListener('click', handleToggleClick);
    ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'dblclick', 'contextmenu']
      .forEach((type) => btn.addEventListener(type, stopEvents));
    btn.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (!btn.disabled) btn.click();
      }
    });
    btn.addEventListener('keyup', stopEvents);

    const arrow = createEl('button', 'ytp-button yas-arrow');
    arrow.type = 'button';
    arrow.setAttribute('aria-label', 'Выбрать язык перевода и настроек');
    arrow.setAttribute('aria-haspopup', 'dialog');
    arrow.setAttribute('aria-expanded', 'false');
    arrow.setAttribute('aria-controls', PANEL_ID);
    arrow.title = 'Выбрать язык и настройки';
    arrow.appendChild(createUiIcon('chevron'));
    arrow.addEventListener('click', handleArrowClick);
    ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'dblclick', 'contextmenu']
      .forEach((type) => arrow.addEventListener(type, stopEvents));
    arrow.addEventListener('keydown', stopEvents);
    arrow.addEventListener('keyup', stopEvents);

    group.appendChild(btn);
    group.appendChild(arrow);
    toggleBtn = btn;
    arrowBtn = arrow;
    return group;
  }

  function ensureControl(player) {
    const outer = player.querySelector('.ytp-right-controls');
    if (!outer) return false;
    const host = outer.querySelector('.ytp-right-controls-left') || outer;
    if (!controlEl) controlEl = createControlGroup();
    if (controlEl.parentElement !== host) {
      host.insertBefore(controlEl, host.firstElementChild || null);
    }
    controlHost = host;

    if (panelOpen && panelPlayer && panelPlayer !== player) closePanel(false);
    if (panelOpen && panelEl && panelPlayer === player && panelEl.parentElement !== player) {
      player.appendChild(panelEl);
    }
    return true;
  }

  function removeControl() {
    closePanel(false);
    if (controlEl) controlEl.remove();
    controlEl = null;
    toggleBtn = null;
    arrowBtn = null;
    controlHost = null;
  }

  function renderControls() {
    if (!controlEl || !toggleBtn || !arrowBtn || !lastState) return;
    const state = lastState;
    const meta = LANGS.getLanguageInfo(state.preferred || preferredCode);
    let visual = 'loading';
    if (state.status === 'available') visual = 'available';
    else if (state.status === 'active') visual = 'active';
    else if (state.status === 'unavailable') visual = 'unavailable';
    else if (state.status === 'switching') visual = 'switching';

    const isDisabled = visual !== 'available' && visual !== 'active';
    const label = tooltipForState(state);

    controlEl.dataset.yasState = visual;
    toggleBtn.dataset.yasState = visual;
    toggleBtn.disabled = isDisabled;
    toggleBtn.title = label;
    toggleBtn.setAttribute('aria-label', label);

    const codeEl = toggleBtn.querySelector('.yas-btn__code');
    if (codeEl && codeEl.textContent !== meta.short) codeEl.textContent = meta.short;
    const markEl = toggleBtn.querySelector('.yas-btn__mark');
    if (markEl) {
      const iconName = visual === 'switching' ? 'loading' : visual;
      if (markEl.dataset.icon !== iconName) {
        markEl.dataset.icon = iconName;
        markEl.replaceChildren();
        const icon = createMarkIcon(iconName);
        if (icon) markEl.appendChild(icon);
      }
    }

    const arrowLabel = panelOpen
      ? 'Закрыть выбор языка и настроек'
      : 'Выбрать язык перевода и настроек';
    arrowBtn.setAttribute('aria-expanded', String(panelOpen));
    arrowBtn.title = panelOpen ? 'Закрыть выбор языка' : 'Выбрать язык и настройки';
    arrowBtn.setAttribute('aria-label', arrowLabel);
  }

  function publishState(state, targetRaw, originalRaw, force) {
    lastState = state;
    lastTargetRaw = targetRaw || null;
    lastOriginalRaw = originalRaw || null;
    renderControls();
    const key = JSON.stringify(state);
    if (force || key !== lastPostedKey) {
      lastPostedKey = key;
      post({ type: 'STATE', state });
    }
  }

  function showToast(text) {
    const player = document.querySelector('#movie_player');
    if (!player) return;
    if (!toastEl) {
      toastEl = createEl('div', 'yas-toast');
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
    }
    if (toastEl.parentElement !== player) player.appendChild(toastEl);
    toastEl.textContent = text;
    clearTimeout(toastTimer);
    toastEl.classList.remove('yas-toast--visible');
    // Перезапускаем короткую анимацию появления для повторных сообщений.
    void toastEl.offsetWidth;
    toastEl.classList.add('yas-toast--visible');
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.classList.remove('yas-toast--visible');
    }, 2400);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    if (toastEl) toastEl.classList.remove('yas-toast--visible');
  }

  function readCurrentAudioInfo(player) {
    try {
      if (!player || typeof player.getAudioTrack !== 'function') return null;
      const current = player.getAudioTrack();
      if (!current || typeof current.getLanguageInfo !== 'function') return null;
      const info = current.getLanguageInfo();
      if (!info || typeof info.id !== 'string' || !info.id) return null;
      return {
        id: info.id,
        name: typeof info.name === 'string' ? info.name : '',
      };
    } catch (_) {
      return null;
    }
  }

  function findRawTrackById(rawTracks, id) {
    for (const rawTrack of rawTracks) {
      try {
        const info = rawTrack.getLanguageInfo();
        if (info && info.id === id) return rawTrack;
      } catch (_) {}
    }
    return null;
  }

  async function waitForActiveTrack(player, targetId, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const livePlayer = document.querySelector('#movie_player') || player;
      const info = readCurrentAudioInfo(livePlayer);
      if (info && info.id === targetId) return true;
      await sleep(90);
    }
    return false;
  }

  /**
   * Единая точка переключения звука: и для клика по кнопке, и для автозапуска.
   * Переключение всегда подтверждается фактическим getAudioTrack(), а не только
   * отсутствием исключения из setAudioTrack().
   */
  async function launchSwitch(options) {
    if (switching) return;
    switching = true;
    const baseState = options.baseState;
    const videoIdAtCall = baseState.videoId || getVideoIdFromUrl();
    const switchingState = Object.assign({}, baseState, { status: 'switching', reason: null });
    publishState(switchingState, options.targetRaw, options.originalRaw, true);

    try {
      const player = document.querySelector('#movie_player');
      if (!player) throw new Error('Player is unavailable');
      if (typeof player.setAudioTrack !== 'function') {
        throw new Error('setAudioTrack is unavailable');
      }
      await player.setAudioTrack(options.rawTrack);
      const confirmed = await waitForActiveTrack(player, options.expectedId, SWITCH_CONFIRM_TIMEOUT_MS);
      if (!confirmed) throw new Error('Player did not confirm the selected audio track');

      if (!options.auto && getVideoIdFromUrl() === videoIdAtCall) {
        if (options.direction === 'toTranslation') {
          showToast(`Включён перевод: ${LANGS.getLanguageInfo(preferredCode).name}`);
        } else {
          showToast(`Включён оригинал: ${baseState.originalTrackName || 'оригинальная дорожка'}`);
        }
      }
    } catch (error) {
      console.warn('[Дубляж] Не удалось переключить звуковую дорожку:', error);
      if (!options.auto && getVideoIdFromUrl() === videoIdAtCall) {
        showToast('Не удалось переключить звуковую дорожку. Попробуйте ещё раз.');
      }
    } finally {
      switching = false;
      refresh(true);
    }
  }

  function handleToggleClick(event) {
    event.preventDefault();
    event.stopPropagation();
    if (switching || !lastState) return;
    if (panelOpen) closePanel(false);

    const state = lastState;
    const player = document.querySelector('#movie_player');
    if (!player) return;
    if (isAdPlaying(player)) {
      showToast('Во время рекламы переключить дорожку нельзя');
      return;
    }
    if (getVideoIdFromUrl() !== state.videoId) return;

    const key = autoKey(state.videoId, preferredCode);

    if (state.status === 'active') {
      if (!lastOriginalRaw || !state.originalTrackId) {
        showToast('Не удалось найти оригинальную дорожку');
        return;
      }
      autoAppliedFor = key;
      autoEnable = false;
      post({ type: 'SET_AUTO_ENABLE', value: false });
      launchSwitch({
        rawTrack: lastOriginalRaw,
        expectedId: state.originalTrackId,
        direction: 'toOriginal',
        auto: false,
        baseState: Object.assign({}, state, { autoEnable: false }),
        targetRaw: lastTargetRaw,
        originalRaw: lastOriginalRaw,
      });
      return;
    }

    if (state.status === 'available' && lastTargetRaw && state.targetTrackId) {
      autoAppliedFor = key;
      autoEnable = true;
      post({ type: 'SET_AUTO_ENABLE', value: true });
      launchSwitch({
        rawTrack: lastTargetRaw,
        expectedId: state.targetTrackId,
        direction: 'toTranslation',
        auto: false,
        baseState: Object.assign({}, state, { autoEnable: true }),
        targetRaw: lastTargetRaw,
        originalRaw: lastOriginalRaw,
      });
    }
  }

  /* ── Аккордеон выбора языка и настроек ───────────────────────────── */

  function focusPanelElement(selector) {
    if (!panelEl) return false;
    const target = panelEl.querySelector(selector);
    if (target && typeof target.focus === 'function') {
      target.focus({ preventScroll: true });
      return true;
    }
    return false;
  }

  function syncPanelSetting() {
    if (panelAutoInput) panelAutoInput.checked = autoEnable;
    if (panelAutoState) panelAutoState.textContent = autoEnable ? 'включён' : 'выключен';
  }

  function createPanelHead() {
    const head = createEl('div', 'yas-panel__head');

    if (panelView === 'settings') {
      const back = createEl('button', 'yas-panel__back');
      back.type = 'button';
      back.title = 'Назад к выбору языка';
      back.setAttribute('aria-label', 'Назад к выбору языка');
      back.appendChild(createUiIcon('back'));
      back.addEventListener('click', () => {
        panelView = 'languages';
        renderPanel();
        focusPanelElement('.yas-lang[aria-checked="true"]') || focusPanelElement('.yas-panel__gear');
      });
      head.appendChild(back);
    }

    const heading = createEl('div', 'yas-panel__heading');
    heading.appendChild(createEl('span', 'yas-panel__eyebrow', panelView === 'settings' ? 'Перевод звука' : 'По умолчанию'));
    heading.appendChild(createEl('strong', 'yas-panel__title', panelView === 'settings' ? 'Настройки' : 'Язык перевода'));
    head.appendChild(heading);

    const gear = createEl('button', 'yas-panel__gear');
    gear.type = 'button';
    gear.title = panelView === 'settings' ? 'Назад к выбору языка' : 'Настройки перевода';
    gear.setAttribute('aria-label', gear.title);
    gear.setAttribute('aria-expanded', String(panelView === 'settings'));
    gear.appendChild(createUiIcon('gear'));
    gear.addEventListener('click', () => {
      panelView = panelView === 'settings' ? 'languages' : 'settings';
      renderPanel();
      focusPanelElement('.yas-panel__gear');
    });
    head.appendChild(gear);
    return head;
  }

  function appendLanguageSection(list, title, entries) {
    const label = createEl('div', 'yas-langs__label', title);
    label.setAttribute('aria-hidden', 'true');
    list.appendChild(label);

    for (const entry of entries) {
      const selected = entry.code === preferredCode;
      const btn = createEl('button', 'yas-lang');
      btn.type = 'button';
      btn.dataset.code = entry.code;
      btn.title = `Перевод на «${entry.name}»`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(selected));

      const code = createEl('span', 'yas-lang__code', entry.short || LANGS.getLanguageInfo(entry.code).short);
      code.setAttribute('aria-hidden', 'true');
      const name = createEl('span', 'yas-lang__name', entry.name);
      const check = createEl('span', 'yas-lang__check');
      check.setAttribute('aria-hidden', 'true');
      if (selected) check.appendChild(createUiIcon('check'));

      btn.appendChild(code);
      btn.appendChild(name);
      btn.appendChild(check);
      btn.addEventListener('click', () => choosePanelLanguage(entry.code));
      list.appendChild(btn);
    }
  }

  function createLanguagesBody() {
    const body = createEl('div', 'yas-panel__body yas-panel__body--languages');
    const list = createEl('div', 'yas-langs');
    list.setAttribute('role', 'radiogroup');
    list.setAttribute('aria-label', 'Язык перевода');

    const entries = LANGS.LANGUAGES.map((language) => ({
      code: language.code,
      name: language.name,
      short: language.short,
      popular: Boolean(language.popular),
    }));
    if (!entries.some((entry) => entry.code === preferredCode)) {
      const info = LANGS.getLanguageInfo(preferredCode);
      entries.push({ code: preferredCode, name: info.name, short: info.short, popular: false });
    }

    appendLanguageSection(list, 'Популярные', entries.filter((entry) => entry.popular));
    appendLanguageSection(list, 'Другие языки', entries.filter((entry) => !entry.popular));
    body.appendChild(list);
    return body;
  }

  function createSettingsBody() {
    const body = createEl('div', 'yas-panel__body yas-panel__body--settings');
    const row = createEl('div', 'yas-setting');

    const copy = createEl('div', 'yas-setting__copy');
    copy.appendChild(createEl('div', 'yas-setting__title', 'Автозапуск перевода'));
    copy.appendChild(createEl('div', 'yas-setting__sub', 'На новых вкладках и роликах'));
    row.appendChild(copy);

    const switchLabel = createEl('label', 'yas-switch');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'yas-switch__input';
    input.checked = autoEnable;
    input.setAttribute('role', 'switch');
    input.setAttribute('aria-label', 'Включать перевод по умолчанию на новых вкладках');
    const track = createEl('span', 'yas-switch__track');
    track.appendChild(createEl('span', 'yas-switch__thumb'));
    switchLabel.appendChild(input);
    switchLabel.appendChild(track);
    row.appendChild(switchLabel);

    const stateLine = createEl('div', 'yas-setting__state');
    stateLine.setAttribute('aria-live', 'polite');
    stateLine.appendChild(document.createTextNode('Сейчас: '));
    const stateValue = createEl('strong', '', autoEnable ? 'включён' : 'выключен');
    stateLine.appendChild(stateValue);

    const languageName = LANGS.getLanguageInfo(preferredCode).name;
    const note = createEl(
      'p',
      'yas-panel__note',
      `Если перевод на языке «${languageName}» доступен, он включится сам на новых вкладках. Кнопка в плеере запоминает последнее действие; на текущий ролик эта настройка не влияет.`
    );

    input.addEventListener('change', (event) => handleAutoSettingChange(event.target.checked));
    panelAutoInput = input;
    panelAutoState = stateValue;

    body.appendChild(row);
    body.appendChild(stateLine);
    body.appendChild(note);
    return body;
  }

  function renderPanel() {
    if (!panelEl) return;
    panelEl.dataset.view = panelView;
    panelAutoInput = null;
    panelAutoState = null;
    const head = createPanelHead();
    const body = panelView === 'settings' ? createSettingsBody() : createLanguagesBody();
    panelEl.replaceChildren(head, body);
  }

  function openPanel(view) {
    const player = document.querySelector('#movie_player');
    if (!player) return;
    panelOpen = true;
    panelView = view || 'languages';
    panelPlayer = player;

    if (!panelEl) {
      panelEl = createEl('section', 'yas-panel');
      panelEl.id = PANEL_ID;
      panelEl.setAttribute('role', 'dialog');
      panelEl.setAttribute('aria-label', 'Перевод звука YouTube');
      panelEl.tabIndex = -1;
      ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'contextmenu']
        .forEach((type) => panelEl.addEventListener(type, stopEvents));
      panelEl.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          closePanel(true);
        }
      });
      panelEl.addEventListener('keyup', stopEvents);
    }

    if (panelEl.parentElement !== player) player.appendChild(panelEl);
    renderPanel();
    renderControls();
    document.addEventListener('pointerdown', onDocumentPointerDown, true);
    panelEl.focus({ preventScroll: true });
  }

  function closePanel(restoreFocus) {
    if (!panelOpen && !panelEl) return;
    const wasOpen = panelOpen;
    panelOpen = false;
    if (panelEl) panelEl.remove();
    document.removeEventListener('pointerdown', onDocumentPointerDown, true);
    renderControls();
    if (wasOpen && restoreFocus && arrowBtn) arrowBtn.focus({ preventScroll: true });
  }

  function onDocumentPointerDown(event) {
    if (!panelOpen) return;
    const target = event.target;
    if (panelEl && target instanceof Node && panelEl.contains(target)) return;
    if (controlEl && target instanceof Node && controlEl.contains(target)) return;
    closePanel(false);
  }

  function handleArrowClick(event) {
    event.preventDefault();
    event.stopPropagation();
    if (switching) return;
    if (panelOpen) {
      closePanel(false);
      return;
    }
    openPanel('languages');
  }

  function choosePanelLanguage(code) {
    if (switching) return;
    const next = LANGS.normalizeCode(code);
    if (!next) return;
    const changed = next !== preferredCode;
    if (changed) {
      preferredCode = next;
      post({ type: 'SET_LANGUAGE', lang: next });
    }
    closePanel(true);
    if (changed) refresh(true);
    else renderControls();
  }

  function handleAutoSettingChange(checked) {
    const next = Boolean(checked);
    if (next === autoEnable) {
      syncPanelSetting();
      return;
    }
    autoEnable = next;

    // Настройка «На новых вкладках» не меняет звук текущего ролика.
    // Если текущее видео уже загружено, фиксируем его как обработанное,
    // чтобы включение настройки не переключило его задним числом.
    if (next) {
      const videoId = getVideoIdFromUrl();
      if (videoId && lastState && lastState.videoId === videoId) {
        autoAppliedFor = autoKey(videoId, preferredCode);
      }
    }

    post({ type: 'SET_AUTO_ENABLE', value: autoEnable });
    if (lastState) {
      publishState(
        Object.assign({}, lastState, { autoEnable }),
        lastTargetRaw,
        lastOriginalRaw,
        false
      );
    }
    syncPanelSetting();
  }

  /* ── Чтение состояния плеера ───────────────────────────────────────── */

  function refresh(force) {
    if (switching) return;
    if (location.href !== lastHref) {
      lastHref = location.href;
      navigationAt = Date.now();
      hideToast();
      closePanel(false);
    }

    const videoId = getVideoIdFromUrl();
    if (!videoId) {
      autoAppliedFor = '';
      removeControl();
      publishState(emptyState('idle', 'not-watch', ''), null, null, Boolean(force));
      return;
    }

    const player = document.querySelector('#movie_player');
    const controls = player ? player.querySelector('.ytp-right-controls') : null;
    if (!player || !controls) {
      removeControl();
      publishState(emptyState('loading', 'no-player', videoId), null, null, Boolean(force));
      return;
    }
    ensureControl(player);

    let playerVideoId = '';
    try {
      const data = typeof player.getVideoData === 'function' ? player.getVideoData() : null;
      playerVideoId = data && typeof data.video_id === 'string' ? data.video_id : '';
    } catch (_) {}
    if (playerVideoId && playerVideoId !== videoId) {
      const timedOut = Date.now() - navigationAt >= NO_DATA_GRACE_MS;
      publishState(
        emptyState(timedOut ? 'unavailable' : 'loading', 'no-data', videoId),
        null,
        null,
        Boolean(force)
      );
      return;
    }

    let rawTracks = null;
    try {
      if (typeof player.getAvailableAudioTracks === 'function') {
        const list = player.getAvailableAudioTracks();
        if (list && typeof list[Symbol.iterator] === 'function') rawTracks = Array.from(list);
      }
    } catch (_) {
      rawTracks = null;
    }

    if (!rawTracks || rawTracks.length === 0) {
      const timedOut = Date.now() - navigationAt >= NO_DATA_GRACE_MS;
      publishState(
        emptyState(timedOut ? 'unavailable' : 'loading', 'no-data', videoId),
        null,
        null,
        Boolean(force)
      );
      return;
    }

    const specs = [];
    for (const rawTrack of rawTracks) {
      try {
        if (!rawTrack || typeof rawTrack.getLanguageInfo !== 'function') continue;
        const info = rawTrack.getLanguageInfo();
        if (!info) continue;
        specs.push({
          id: typeof info.id === 'string' ? info.id : '',
          name: typeof info.name === 'string' ? info.name : '',
          isDefault: Boolean(info.isDefault),
          isAutoDubbed: Boolean(info.isAutoDubbed),
        });
      } catch (_) {}
    }
    const tracks = CORE.normalizeTracks(specs);
    if (tracks.length === 0) {
      const timedOut = Date.now() - navigationAt >= NO_DATA_GRACE_MS;
      publishState(
        emptyState(timedOut ? 'unavailable' : 'loading', 'no-data', videoId),
        null,
        null,
        Boolean(force)
      );
      return;
    }

    const target = CORE.pickTranslationTrack(tracks, preferredCode);
    let original = CORE.pickOriginalTrack(tracks);
    if (original && target && original.id === target.id) original = null;
    const current = readCurrentAudioInfo(player);
    const activeId = current ? current.id : null;
    const activeTrack = activeId ? tracks.find((track) => track.id === activeId) : null;
    const activeTrackName = (current && current.name) || (activeTrack && activeTrack.name) || null;

    let targetRaw = null;
    let originalRaw = null;
    if (target) {
      targetRaw = findRawTrackById(rawTracks, target.id);
      if (!targetRaw) {
        // Дорожка есть в нормализованном списке, но сам объект игрока недоступен.
        // Не показываем активную кнопку, которой нельзя воспользоваться.
        const timedOut = Date.now() - navigationAt >= NO_DATA_GRACE_MS;
        publishState(
          emptyState(timedOut ? 'unavailable' : 'loading', 'no-data', videoId),
          null,
          null,
          Boolean(force)
        );
        return;
      }
    }
    if (original) originalRaw = findRawTrackById(rawTracks, original.id);

    let status = 'unavailable';
    let reason = 'no-track';
    if (target) {
      if (activeId && activeId === target.id) status = 'active';
      else status = 'available';
      reason = null;
    }

    const meta = LANGS.getLanguageInfo(preferredCode);
    const publicTracks = tracks.map((track) => ({
      id: track.id,
      code: track.code,
      name: track.name,
      isOriginal: track.isOriginal,
      isAutoDubbed: track.isAutoDubbed,
      target: Boolean(target && track.id === target.id),
      active: Boolean(activeId && track.id === activeId),
    }));
    const state = {
      status,
      reason,
      preferred: preferredCode,
      preferredName: meta.name,
      preferredShort: meta.short,
      autoEnable,
      targetTrackId: target ? target.id : null,
      activeTrackId: activeId,
      activeTrackName,
      originalTrackId: original ? original.id : null,
      originalTrackName: original ? (original.name || original.id || null) : null,
      tracks: publicTracks,
      videoId,
    };

    // Если нужный перевод уже звучит, эта пара «видео + язык» обработана:
    // ручное переключение через меню YouTube не будет перебито автозапуском.
    const key = autoKey(videoId, preferredCode);
    if (status === 'active') autoAppliedFor = key;

    if (target && autoEnable && status === 'available' && targetRaw
      && autoAppliedFor !== key && !isAdPlaying(player)) {
      autoAppliedFor = key;
      launchSwitch({
        rawTrack: targetRaw,
        expectedId: target.id,
        direction: 'toTranslation',
        auto: true,
        baseState: state,
        targetRaw,
        originalRaw,
      });
      return;
    }

    publishState(state, targetRaw, originalRaw, Boolean(force));
  }

  function onNavigationSignal() {
    lastHref = location.href;
    navigationAt = Date.now();
    hideToast();
    closePanel(false);
    refresh(true);
  }

  function onPageMessage(event) {
    if (event.source !== window) return;
    const message = event.data;
    if (!message || message.channel !== CHANNEL || message.source !== 'bridge') return;

    if (message.type === 'CONFIG') {
      const nextLanguage = LANGS.normalizeCode(message.lang);
      const nextAuto = Boolean(message.autoEnable);
      const hadConfig = configReceived;
      const languageChanged = Boolean(nextLanguage) && nextLanguage !== preferredCode;
      const autoChanged = nextAuto !== autoEnable;

      if (nextLanguage) preferredCode = nextLanguage;
      autoEnable = nextAuto;
      configReceived = true;

      // Изменение только настройки автозапуска (например, в другой вкладке)
      // не должно задним числом переключать уже открытые ролики.
      if (hadConfig && !languageChanged && autoChanged) {
        const videoId = getVideoIdFromUrl();
        if (videoId && autoEnable) autoAppliedFor = autoKey(videoId, preferredCode);
      }

      if (panelOpen) {
        if (languageChanged) renderPanel();
        else syncPanelSetting();
      }
      if (!switching) refresh(true);
      return;
    }

    if (message.type === 'PING') {
      post({ type: 'READY' });
    }
  }

  window.addEventListener('message', onPageMessage);
  window.addEventListener('yt-navigate-finish', onNavigationSignal, true);
  window.addEventListener('pageshow', onNavigationSignal, true);
  window.addEventListener('yt-player-updated', () => {
    if (!switching) refresh();
  }, true);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });

  post({ type: 'READY' });
  refresh();
  pollTimer = setInterval(() => refresh(), POLL_INTERVAL_MS);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      refresh();
      post({ type: 'READY' });
    }, { once: true });
  }
})();

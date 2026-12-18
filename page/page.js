(function startPage() {
  'use strict';

  if (globalThis.__YASAudioSwitchPageLoaded) return;
  globalThis.__YASAudioSwitchPageLoaded = true;

  const LANGS = globalThis.YASLanguages;
  const CORE = globalThis.YASCore;
  const FLAGS = globalThis.YASFlags || {};
  const I18N = globalThis.YASI18n;
  if (!LANGS || !CORE || !I18N) return;

  const CHANNEL = 'yt-audio-switch:v2';
  const PANEL_ID = 'yas-audio-panel';
  const POLL_INTERVAL_MS = 600;
  const NO_DATA_GRACE_MS = 7000;
  const SWITCH_CONFIRM_TIMEOUT_MS = 3500;
  const SPEED_CLOSE_DELAY_MS = 220;
  const SPEED_HOVER_INTENT_MS = 300;
  const SPEED_RAIL_ID = 'yas-speed-rail';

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
  let showFlags = true;
  let uiLanguage = I18N.DEFAULT;
  let playbackRatePreference = null;
  let configReceived = false;
  let switching = false;

  let lastHref = location.href;
  let navigationAt = Date.now();
  let autoAppliedFor = '';

  let controlEl = null;
  let toggleBtn = null;
  let arrowBtn = null;
  let controlHost = null;
  let speedEl = null;
  let speedToggle = null;
  let speedValueEl = null;
  let speedRail = null;
  let speedMinusBtn = null;
  let speedPlusBtn = null;
  let speedPresetButtons = [];
  let speedOpen = false;
  let speedPinned = false;
  let speedHovered = false;
  let speedCloseTimer = 0;
  let speedOpenTimer = 0;
  let speedPointerVisitedStep = false;
  let actualPlaybackRate = CORE.PLAYBACK_RATE_DEFAULT;
  let speedAppliedVideoId = '';

  let panelEl = null;
  let panelPlayer = null;
  let panelOpen = false;
  let panelView = 'languages';
  let panelAutoInput = null;
  let panelAutoState = null;
  let panelFlagsInput = null;
  let panelFlagsState = null;
  let panelUiTrigger = null;
  let panelUiMenu = null;
  let panelUiMenuOpen = false;

  let toastEl = null;
  let toastTimer = 0;

  let lastState = null;
  let lastTargetRaw = null;
  let lastOriginalRaw = null;
  let lastRawTracks = new Map();
  let lastPostedKey = '';
  let renderedPanelSig = '';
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

  function t(key, params) {
    return I18N.translate(uiLanguage, key, params);
  }

  function languageDisplayName(code) {
    return LANGS.getDisplayName(code, uiLanguage);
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

  function createFlagIcon(flagKey, className) {
    const src = FLAGS[flagKey] || FLAGS._generic;
    if (!src) return null;
    const img = document.createElement('img');
    img.className = className || 'yas-flag';
    img.dataset.flag = FLAGS[flagKey] ? flagKey : '_generic';
    img.src = src;
    img.alt = '';
    img.width = 22;
    img.height = 16;
    img.draggable = false;
    img.decoding = 'async';
    img.setAttribute('aria-hidden', 'true');
    return img;
  }

  function statePanelSignature(state) {
    if (!state) return '';
    return JSON.stringify([
      state.videoId || '',
      state.status || '',
      state.preferred || '',
      state.showFlags === false ? '0' : '1',
      uiLanguage,
      state.targetTrackId || '',
      state.originalTrackId || '',
      state.activeTrackId || '',
      (state.tracks || []).map((track) => [track.id, track.active, track.target, track.isOriginal]),
    ]);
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
      showFlags,
      targetTrackId: null,
      activeTrackId: null,
      activeTrackName: null,
      originalTrackId: null,
      originalTrackName: null,
      originalTrackCode: null,
      activeTrackCode: null,
      tracks: [],
      videoId: videoId || '',
    };
  }

  function tooltipForState(state) {
    const name = languageDisplayName(state.preferred || preferredCode);
    if (state.status === 'loading') return t('page.tooltip.loading');
    if (state.status === 'switching') return t('page.tooltip.switching');
    if (state.status === 'active') return t('page.tooltip.active');
    if (state.status === 'available') return t('page.tooltip.available', { name });
    if (state.reason === 'no-data') {
      return t('page.tooltip.noData');
    }
    return t('page.tooltip.unavailable', { name });
  }

  /* ── Скорость воспроизведения ───────────────────────────────────────── */

  function speedRateText(value) {
    return `${CORE.formatPlaybackRate(value)}×`;
  }

  function clearSpeedCloseTimer() {
    if (speedCloseTimer) {
      clearTimeout(speedCloseTimer);
      speedCloseTimer = 0;
    }
  }

  function clearSpeedOpenTimer() {
    if (speedOpenTimer) {
      clearTimeout(speedOpenTimer);
      speedOpenTimer = 0;
    }
  }

  function renderSpeedControl() {
    if (!speedEl || !speedToggle || !speedValueEl) return;
    const normalized = CORE.normalizePlaybackRate(actualPlaybackRate);
    const displayText = speedRateText(actualPlaybackRate);
    if (speedValueEl.textContent !== displayText) speedValueEl.textContent = displayText;

    const toggleLabel = t('page.speed.toggle', { rate: displayText });
    speedToggle.setAttribute('aria-label', toggleLabel);
    speedToggle.title = toggleLabel;
    speedToggle.setAttribute('aria-expanded', String(speedOpen));
    speedEl.dataset.open = String(speedOpen);
    speedEl.dataset.modified = String(Math.abs(normalized - CORE.PLAYBACK_RATE_DEFAULT) > 0.0001);
    if (speedRail) speedRail.setAttribute('aria-label', t('page.speed.group'));

    if (speedMinusBtn) {
      const target = CORE.stepPlaybackRate(normalized, -1);
      const label = t('page.speed.decrease', { rate: speedRateText(target) });
      speedMinusBtn.disabled = normalized <= CORE.PLAYBACK_RATE_MIN + 0.0001;
      speedMinusBtn.setAttribute('aria-label', label);
      speedMinusBtn.title = label;
    }
    if (speedPlusBtn) {
      const target = CORE.stepPlaybackRate(normalized, 1);
      const label = t('page.speed.increase', { rate: speedRateText(target) });
      speedPlusBtn.disabled = normalized >= CORE.PLAYBACK_RATE_MAX - 0.0001;
      speedPlusBtn.setAttribute('aria-label', label);
      speedPlusBtn.title = label;
    }
    for (const entry of speedPresetButtons) {
      const active = Math.abs(normalized - entry.value) <= 0.0001;
      entry.button.setAttribute('aria-pressed', String(active));
      entry.button.dataset.active = String(active);
      entry.button.setAttribute('aria-label', t('page.speed.preset', { rate: speedRateText(entry.value) }));
    }
  }

  function readPlaybackRateFromPlayer(player) {
    try {
      if (player && typeof player.getPlaybackRate === 'function') {
        const value = Number(player.getPlaybackRate());
        if (Number.isFinite(value) && value > 0) return value;
      }
    } catch (_) {}
    try {
      const video = player && (player.querySelector('video.html5-main-video') || player.querySelector('video'));
      if (video) {
        const value = Number(video.playbackRate);
        if (Number.isFinite(value) && value > 0) return value;
      }
    } catch (_) {}
    return null;
  }

  /**
   * The public YouTube player exposes get/setPlaybackRate. Fall back to the
   * underlying HTMLVideoElement for player variants or future API changes.
   */
  function writePlaybackRateToPlayer(player, rate, notify) {
    if (!player) return false;
    let methodWasCalled = false;
    try {
      if (typeof player.setPlaybackRate === 'function') {
        const result = player.setPlaybackRate(rate);
        methodWasCalled = true;
        if (result && typeof result.then === 'function') {
          result.catch((error) => {
            console.warn('[Audio Switch] Could not change playback speed:', error);
            if (notify) showToast(t('page.toast.speedError'));
            const livePlayer = document.querySelector('#movie_player');
            if (livePlayer) syncActualPlaybackRate(livePlayer);
          });
          return true;
        }
        const actual = readPlaybackRateFromPlayer(player);
        if (actual !== null && Math.abs(actual - rate) <= 0.011) return true;
      }
    } catch (error) {
      console.warn('[Audio Switch] setPlaybackRate failed; trying the video element:', error);
    }
    try {
      const video = player.querySelector('video.html5-main-video') || player.querySelector('video');
      if (video) {
        video.playbackRate = rate;
        return true;
      }
    } catch (error) {
      console.warn('[Audio Switch] Could not set video.playbackRate:', error);
    }
    if (methodWasCalled) return true;
    if (notify) showToast(t('page.toast.speedError'));
    return false;
  }

  function syncActualPlaybackRate(player) {
    const actual = readPlaybackRateFromPlayer(player);
    if (actual === null) return;
    if (Math.abs(actual - actualPlaybackRate) > 0.0005) {
      actualPlaybackRate = actual;
      renderSpeedControl();
    }
  }

  function applyPreferredPlaybackRate(player, videoId) {
    if (!player || playbackRatePreference === null) return;
    speedAppliedVideoId = videoId;
    actualPlaybackRate = playbackRatePreference;
    renderSpeedControl();
    if (!writePlaybackRateToPlayer(player, playbackRatePreference, false)) {
      speedAppliedVideoId = '';
    }
  }

  function syncPlaybackRate(player, videoId, playerVideoId) {
    if (isAdPlaying(player)) {
      speedAppliedVideoId = '';
      syncActualPlaybackRate(player);
      return;
    }
    if (configReceived && playbackRatePreference !== null
      && playerVideoId === videoId && speedAppliedVideoId !== videoId) {
      applyPreferredPlaybackRate(player, videoId);
      return;
    }
    syncActualPlaybackRate(player);
  }

  /**
   * Called only for an explicit click on the extension's speed controls. A
   * hover expands the rail but never changes playback by itself.
   */
  function changePlaybackRate(nextRate) {
    const player = document.querySelector('#movie_player');
    if (!player) return;
    if (isAdPlaying(player)) {
      showToast(t('page.toast.speedAd'));
      return;
    }
    const normalized = CORE.normalizePlaybackRate(nextRate);
    const previousActual = actualPlaybackRate;
    actualPlaybackRate = normalized;
    renderSpeedControl();
    if (!writePlaybackRateToPlayer(player, normalized, true)) {
      actualPlaybackRate = previousActual;
      renderSpeedControl();
      return;
    }
    playbackRatePreference = normalized;
    speedAppliedVideoId = getVideoIdFromUrl();
    post({ type: 'SET_PLAYBACK_RATE', value: normalized });
    renderSpeedControl();
  }

  function handleSpeedPointerEnter() {
    speedHovered = true;
    clearSpeedCloseTimer();
    if (panelOpen) return;
    if (speedOpen) return;
    // Если курсор только что прошёл через − или +, не раскрываем меню на
    // случайном пересечении центрального числа. Осознанное наведение
    // срабатывает через hover intent; прямой заход с видео — сразу.
    if (speedPointerVisitedStep) {
      clearSpeedOpenTimer();
      speedOpenTimer = setTimeout(() => {
        speedOpenTimer = 0;
        if (panelOpen || speedPinned || !speedHovered || speedOpen) return;
        speedOpen = true;
        renderSpeedControl();
      }, SPEED_HOVER_INTENT_MS);
      return;
    }
    speedOpen = true;
    renderSpeedControl();
  }

  function handleSpeedPointerLeave() {
    speedHovered = false;
    clearSpeedOpenTimer();
    if (speedPinned || !speedOpen) return;
    clearSpeedCloseTimer();
    speedCloseTimer = setTimeout(() => {
      speedCloseTimer = 0;
      if (!speedOpen || speedPinned || speedHovered) return;
      speedOpen = false;
      renderSpeedControl();
    }, SPEED_CLOSE_DELAY_MS);
  }

  function handleSpeedStepPointerEnter() {
    speedPointerVisitedStep = true;
  }

  function handleSpeedRootPointerLeave() {
    speedPointerVisitedStep = false;
  }

  function handleSpeedToggleClick(event) {
    event.preventDefault();
    event.stopPropagation();
    clearSpeedOpenTimer();
    if (speedPinned) {
      speedPinned = false;
      clearSpeedCloseTimer();
      if (!speedHovered) speedOpen = false;
      renderSpeedControl();
      return;
    }
    if (panelOpen) closePanel(false);
    clearSpeedCloseTimer();
    speedPinned = true;
    speedOpen = true;
    renderSpeedControl();
  }

  function handleSpeedKeydown(event) {
    event.stopPropagation();
    if (event.key !== 'Escape' || !speedOpen) return;
    event.preventDefault();
    const active = document.activeElement;
    const shouldMoveFocus = Boolean(active && speedEl && speedEl.contains(active) && active !== speedToggle);
    clearSpeedOpenTimer();
    speedPinned = false;
    speedHovered = false;
    clearSpeedCloseTimer();
    speedOpen = false;
    renderSpeedControl();
    if (shouldMoveFocus && speedToggle) speedToggle.focus({ preventScroll: true });
  }

  function onDocumentSpeedPointerDown(event) {
    clearSpeedOpenTimer();
    if (!speedPinned) return;
    const target = event.target;
    if (speedEl && target instanceof Node && speedEl.contains(target)) return;
    speedPinned = false;
    clearSpeedCloseTimer();
    speedOpen = false;
    renderSpeedControl();
  }

  function onDocumentRateChange(event) {
    const player = document.querySelector('#movie_player');
    if (!player || !(event.target instanceof Node) || !player.contains(event.target)) return;
    syncActualPlaybackRate(player);
  }

  function createSpeedControl() {
    const root = createEl('span', 'yas-speed');
    root.dataset.open = 'false';
    root.dataset.modified = 'false';
    const compact = createEl('span', 'yas-speed__compact');

    const toggle = createEl('button', 'yas-speed__toggle');
    toggle.type = 'button';
    toggle.setAttribute('aria-controls', SPEED_RAIL_ID);
    toggle.setAttribute('aria-expanded', 'false');
    const value = createEl('span', 'yas-speed__value', speedRateText(actualPlaybackRate));
    value.setAttribute('aria-hidden', 'true');
    toggle.appendChild(value);
    toggle.addEventListener('click', handleSpeedToggleClick);

    const minus = createEl('button', 'yas-speed__step yas-speed__step--minus', '−');
    minus.type = 'button';
    minus.dataset.speedAction = 'minus';
    minus.addEventListener('pointerenter', handleSpeedStepPointerEnter);
    minus.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      changePlaybackRate(CORE.stepPlaybackRate(actualPlaybackRate, -1));
    });
    compact.appendChild(minus);

    const plus = createEl('button', 'yas-speed__step yas-speed__step--plus', '+');
    plus.type = 'button';
    plus.dataset.speedAction = 'plus';
    plus.addEventListener('pointerenter', handleSpeedStepPointerEnter);
    plus.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      changePlaybackRate(CORE.stepPlaybackRate(actualPlaybackRate, 1));
    });

    const rail = createEl('div', 'yas-speed__rail');
    rail.id = SPEED_RAIL_ID;
    rail.setAttribute('role', 'group');

    const presets = [];
    // Визуально и по порядку Tab: медленнее внизу, быстрее вверху. Меню
    // растёт вверх от числа, поэтому «быстрее» совпадает с движением вверх.
    for (const preset of CORE.PLAYBACK_RATE_PRESETS.slice().reverse()) {
      const button = createEl('button', 'yas-speed__preset', speedRateText(preset));
      button.type = 'button';
      button.dataset.speedAction = 'preset';
      button.dataset.speedValue = String(preset);
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        changePlaybackRate(preset);
      });
      presets.push({ button, value: preset });
      rail.appendChild(button);
    }

    compact.appendChild(toggle);
    compact.appendChild(plus);
    root.appendChild(compact);
    root.appendChild(rail);
    // Меню раскрывает только центральное число. Кнопки − и + — обычные
    // соседние кнопки: они работают и получают отклик без раскрытия меню.
    toggle.addEventListener('pointerenter', handleSpeedPointerEnter);
    toggle.addEventListener('pointerleave', handleSpeedPointerLeave);
    rail.addEventListener('pointerenter', handleSpeedPointerEnter);
    rail.addEventListener('pointerleave', handleSpeedPointerLeave);
    root.addEventListener('pointerleave', handleSpeedRootPointerLeave);
    root.addEventListener('keydown', handleSpeedKeydown);
    root.addEventListener('keyup', stopEvents);
    root.addEventListener('click', stopEvents);
    ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'dblclick', 'contextmenu']
      .forEach((type) => root.addEventListener(type, stopEvents));

    speedEl = root;
    speedToggle = toggle;
    speedValueEl = value;
    speedRail = rail;
    speedMinusBtn = minus;
    speedPlusBtn = plus;
    speedPresetButtons = presets;
    renderSpeedControl();
    return root;
  }

  function createControlGroup() {
    const group = createEl('span', 'yas-control');
    group.dataset.yasState = 'loading';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', t('page.control.ariaLabel'));

    const btn = createEl('button', 'ytp-button yas-btn');
    btn.type = 'button';
    btn.dataset.yasState = 'loading';
    btn.disabled = true;
    btn.title = t('page.tooltip.loading');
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
    arrow.setAttribute('aria-label', t('page.arrow.choose'));
    arrow.setAttribute('aria-haspopup', 'dialog');
    arrow.setAttribute('aria-expanded', 'false');
    arrow.setAttribute('aria-controls', PANEL_ID);
    arrow.title = t('page.arrow.choose');
    arrow.appendChild(createUiIcon('chevron'));
    arrow.addEventListener('click', handleArrowClick);
    ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'dblclick', 'contextmenu']
      .forEach((type) => arrow.addEventListener(type, stopEvents));
    arrow.addEventListener('keydown', stopEvents);
    arrow.addEventListener('keyup', stopEvents);

    group.appendChild(createSpeedControl());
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
    clearSpeedCloseTimer();
    clearSpeedOpenTimer();
    speedOpen = false;
    speedPinned = false;
    speedHovered = false;
    speedPointerVisitedStep = false;
    if (controlEl) controlEl.remove();
    controlEl = null;
    toggleBtn = null;
    arrowBtn = null;
    controlHost = null;
    speedEl = null;
    speedToggle = null;
    speedValueEl = null;
    speedRail = null;
    speedMinusBtn = null;
    speedPlusBtn = null;
    speedPresetButtons = [];
    speedAppliedVideoId = '';
  }

  function renderControls() {
    renderSpeedControl();
    if (controlEl) controlEl.setAttribute('aria-label', t('page.control.ariaLabel'));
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
      ? t('page.arrow.closeLabel')
      : t('page.arrow.choose');
    arrowBtn.setAttribute('aria-expanded', String(panelOpen));
    arrowBtn.title = panelOpen ? t('page.arrow.closeTitle') : t('page.arrow.choose');
    arrowBtn.setAttribute('aria-label', arrowLabel);
  }

  function publishState(state, targetRaw, originalRaw, force) {
    lastState = state;
    lastTargetRaw = targetRaw || null;
    lastOriginalRaw = originalRaw || null;
    renderControls();
    if (panelOpen && panelView === 'languages') {
      const signature = statePanelSignature(state);
      if (signature !== renderedPanelSig) renderPanel();
    }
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
    toastEl.lang = uiLanguage;
    toastEl.dir = uiLanguage === 'ar' ? 'rtl' : 'ltr';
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
          showToast(t('page.toast.translationOn', { name: languageDisplayName(preferredCode) }));
        } else {
          const originalLabel = baseState.originalTrackCode
            ? languageDisplayName(baseState.originalTrackCode)
            : t('page.originalTrackFallback');
          showToast(t('page.toast.originalRestored', { name: originalLabel }));
        }
      }
    } catch (error) {
      console.warn('[Audio Switch] Could not switch the audio track:', error);
      if (!options.auto && getVideoIdFromUrl() === videoIdAtCall) {
        showToast(t('page.toast.switchError'));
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
      showToast(t('page.toast.ad'));
      return;
    }
    if (getVideoIdFromUrl() !== state.videoId) return;

    const key = autoKey(state.videoId, preferredCode);

    if (state.status === 'active') {
      if (!lastOriginalRaw || !state.originalTrackId) {
        showToast(t('page.toast.originalMissing'));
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

  /* ── Аккордеон: доступные дорожки ролика и настройки ───────────────── */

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
    if (panelAutoState) panelAutoState.textContent = autoEnable ? t('page.on') : t('page.off');
  }

  function syncPanelFlagsSetting() {
    if (panelFlagsInput) panelFlagsInput.checked = showFlags;
    if (panelFlagsState) {
      panelFlagsState.textContent = showFlags ? t('page.settings.flags.on') : t('page.settings.flags.off');
    }
  }

  function createPanelHead() {
    const head = createEl('div', 'yas-panel__head');

    if (panelView === 'settings') {
      const back = createEl('button', 'yas-panel__back');
      back.type = 'button';
      back.title = t('page.panel.back');
      back.setAttribute('aria-label', t('page.panel.back'));
      back.appendChild(createUiIcon('back'));
      back.addEventListener('click', () => {
        panelView = 'languages';
        renderPanel();
        focusPanelElement('.yas-lang[aria-checked="true"]') || focusPanelElement('.yas-panel__gear');
      });
      head.appendChild(back);
    }

    const heading = createEl('div', 'yas-panel__heading');
    heading.appendChild(createEl('span', 'yas-panel__eyebrow', panelView === 'settings' ? t('page.panel.eyebrow.settings') : t('page.panel.eyebrow.languages')));
    heading.appendChild(createEl('strong', 'yas-panel__title', panelView === 'settings' ? t('page.panel.title.settings') : t('page.panel.title.languages')));
    head.appendChild(heading);

    const gear = createEl('button', 'yas-panel__gear');
    gear.type = 'button';
    gear.title = panelView === 'settings' ? t('page.panel.back') : t('page.panel.gear');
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

  function createTrackRow(track, state) {
    const meta = LANGS.getLanguageInfo(track.code);
    const active = Boolean(state.activeTrackId && state.activeTrackId === track.id);
    const isOriginal = track.id === state.originalTrackId || Boolean(track.isOriginal);
    const btn = createEl('button', 'yas-lang');
    btn.type = 'button';
    btn.dataset.code = LANGS.normalizeCode(track.code);
    btn.dataset.trackId = track.id;
    btn.dataset.original = String(isOriginal);
    btn.title = t('page.track.playTitle', { name: meta.nativeName });
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(active));

    // Флаги можно заменить нейтральными серыми прямоугольниками с кодом
    // языка. Это только оформление строк; логика выбора дорожки не меняется.
    const flag = showFlags ? createFlagIcon(meta.flag, 'yas-lang__flag yas-flag') : null;
    if (flag) {
      btn.appendChild(flag);
    } else {
      const marker = createEl('span', 'yas-lang__code', meta.short);
      marker.setAttribute('aria-hidden', 'true');
      btn.appendChild(marker);
    }
    const name = createEl('span', 'yas-lang__name', meta.nativeName);
    btn.appendChild(name);
    if (isOriginal) btn.appendChild(createEl('span', 'yas-lang__tag', t('page.track.originalTag')));

    const check = createEl('span', 'yas-lang__check');
    check.setAttribute('aria-hidden', 'true');
    if (active) check.appendChild(createUiIcon('check'));
    btn.appendChild(check);
    btn.addEventListener('click', () => choosePanelTrack(track.id));
    return btn;
  }

  function createLanguagesBody() {
    const body = createEl('div', 'yas-panel__body yas-panel__body--languages');
    const state = lastState;
    const tracks = state && Array.isArray(state.tracks) ? state.tracks : [];
    if (tracks.length === 0) {
      const loading = state && state.status === 'loading';
      body.appendChild(createEl(
        'div',
        'yas-langs__empty',
        loading ? t('page.langs.empty.loading') : t('page.langs.empty.none')
      ));
      return body;
    }

    // Ровно те дорожки, которые вернул YouTube: ничего не добавляем из
    // справочника языков и не скрываем региональные варианты. Оригинал(ы)
    // показываем сверху, после разделителя — все остальные дорожки.
    const groups = CORE.splitTracksOriginalFirst(tracks, state.originalTrackId || '');
    const list = createEl('div', 'yas-langs');
    list.setAttribute('role', 'radiogroup');
    list.setAttribute('aria-label', t('page.langs.radiogroup'));

    for (const track of groups.original) list.appendChild(createTrackRow(track, state));
    if (groups.original.length && groups.translations.length) {
      const divider = createEl('div', 'yas-langs__divider');
      divider.setAttribute('role', 'separator');
      list.appendChild(divider);
    }
    for (const track of groups.translations) list.appendChild(createTrackRow(track, state));
    body.appendChild(list);
    return body;
  }

  function createSettingsBody() {
    const body = createEl('div', 'yas-panel__body yas-panel__body--settings');
    const row = createEl('div', 'yas-setting yas-setting--autoplay');

    const copy = createEl('div', 'yas-setting__copy');
    copy.appendChild(createEl('div', 'yas-setting__title', t('page.settings.autoplay.title')));
    copy.appendChild(createEl('div', 'yas-setting__sub', t('page.settings.autoplay.sub')));
    row.appendChild(copy);

    const switchLabel = createEl('label', 'yas-switch');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'yas-switch__input';
    input.checked = autoEnable;
    input.setAttribute('role', 'switch');
    input.setAttribute('aria-label', t('page.settings.autoplay.aria'));
    const track = createEl('span', 'yas-switch__track');
    track.appendChild(createEl('span', 'yas-switch__thumb'));
    switchLabel.appendChild(input);
    switchLabel.appendChild(track);
    row.appendChild(switchLabel);

    const stateLine = createEl('div', 'yas-setting__state yas-setting__state--autoplay');
    stateLine.setAttribute('aria-live', 'polite');
    stateLine.appendChild(document.createTextNode(t('page.currently')));
    const stateValue = createEl('strong', '', autoEnable ? t('page.on') : t('page.off'));
    stateLine.appendChild(stateValue);

    const languageName = languageDisplayName(preferredCode);
    const note = createEl(
      'p',
      'yas-panel__note',
      t('page.settings.autoplay.note', { name: languageName })
    );

    input.addEventListener('change', (event) => handleAutoSettingChange(event.target.checked));
    panelAutoInput = input;
    panelAutoState = stateValue;

    body.appendChild(row);
    body.appendChild(stateLine);
    body.appendChild(note);

    // Второй переключатель: вместо цветных флагов можно показывать
    // минималистичные серые плашки с кодом языка.
    const flagsRow = createEl('div', 'yas-setting yas-setting--flags');
    const flagsCopy = createEl('div', 'yas-setting__copy');
    flagsCopy.appendChild(createEl('div', 'yas-setting__title', t('page.settings.flags.title')));
    flagsCopy.appendChild(createEl('div', 'yas-setting__sub', t('page.settings.flags.sub')));
    flagsRow.appendChild(flagsCopy);

    const flagsSwitchLabel = createEl('label', 'yas-switch');
    const flagsInput = document.createElement('input');
    flagsInput.type = 'checkbox';
    flagsInput.className = 'yas-switch__input yas-flags__input';
    flagsInput.checked = showFlags;
    flagsInput.setAttribute('role', 'switch');
    flagsInput.setAttribute('aria-label', t('page.settings.flags.aria'));
    const flagsTrack = createEl('span', 'yas-switch__track');
    flagsTrack.appendChild(createEl('span', 'yas-switch__thumb'));
    flagsSwitchLabel.appendChild(flagsInput);
    flagsSwitchLabel.appendChild(flagsTrack);
    flagsRow.appendChild(flagsSwitchLabel);

    const flagsState = createEl('div', 'yas-setting__state yas-setting__state--flags');
    flagsState.setAttribute('aria-live', 'polite');
    flagsState.appendChild(document.createTextNode(t('page.currently')));
    const flagsValue = createEl('strong', '', showFlags ? t('page.settings.flags.on') : t('page.settings.flags.off'));
    flagsState.appendChild(flagsValue);

    flagsInput.addEventListener('change', (event) => handleFlagsSettingChange(event.target.checked));
    panelFlagsInput = flagsInput;
    panelFlagsState = flagsValue;

    body.appendChild(flagsRow);
    body.appendChild(flagsState);

    // Interface language accordion: collapsed by default, seven native names.
    const uiRow = createEl('div', 'yas-setting yas-setting--interface');
    const trigger = createEl('button', 'yas-ui-picker__trigger');
    trigger.type = 'button';
    trigger.setAttribute('aria-label', t('page.settings.interface.aria'));
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', String(panelUiMenuOpen));
    const uiCopy = createEl('span', 'yas-setting__copy');
    uiCopy.appendChild(createEl('span', 'yas-setting__title', t('page.settings.interface.title')));
    uiCopy.appendChild(createEl('span', 'yas-setting__sub', t('page.settings.interface.sub')));
    trigger.appendChild(uiCopy);
    const currentUi = I18N.UI_LANGUAGES.find((item) => item.code === uiLanguage) || I18N.UI_LANGUAGES[0];
    const currentLabel = createEl('span', 'yas-ui-picker__current');
    currentLabel.appendChild(createEl('span', 'yas-ui-picker__value', currentUi.label));
    const chevron = createUiIcon('chevron');
    chevron.setAttribute('aria-hidden', 'true');
    currentLabel.appendChild(chevron);
    trigger.appendChild(currentLabel);
    uiRow.appendChild(trigger);

    const menu = createEl('div', 'yas-ui-picker__menu');
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', t('page.settings.interface.aria'));
    menu.hidden = !panelUiMenuOpen;
    const options = [];
    for (const item of I18N.UI_LANGUAGES) {
      const option = createEl('button', 'yas-ui-picker__option');
      option.type = 'button';
      option.dataset.uiLang = item.code;
      option.lang = item.code;
      option.dir = item.code === 'ar' ? 'rtl' : 'ltr';
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(item.code === uiLanguage));
      option.appendChild(createEl('span', 'yas-ui-picker__name', item.label));
      if (item.code === uiLanguage) {
        const checkWrap = createEl('span', 'yas-ui-picker__check');
        const check = createUiIcon('check');
        check.setAttribute('aria-hidden', 'true');
        checkWrap.appendChild(check);
        option.appendChild(checkWrap);
      }
      option.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        panelUiMenuOpen = false;
        handleUiLanguageChange(item.code);
      });
      options.push(option);
      menu.appendChild(option);
    }
    uiRow.appendChild(menu);
    panelUiTrigger = trigger;
    panelUiMenu = menu;

    const focusOption = (option) => {
      if (option && typeof option.focus === 'function') option.focus({ preventScroll: true });
    };
    const setUiMenuOpen = (open) => {
      panelUiMenuOpen = Boolean(open);
      menu.hidden = !panelUiMenuOpen;
      trigger.setAttribute('aria-expanded', String(panelUiMenuOpen));
      if (panelUiMenuOpen) {
        focusOption(options.find((option) => option.dataset.uiLang === uiLanguage) || options[0]);
      }
    };
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      setUiMenuOpen(!panelUiMenuOpen);
    });
    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        event.stopPropagation();
        setUiMenuOpen(true);
      }
    });
    menu.addEventListener('keydown', (event) => {
      const index = options.indexOf(document.activeElement);
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setUiMenuOpen(false);
        trigger.focus({ preventScroll: true });
        return;
      }
      if (event.key === 'Tab') {
        panelUiMenuOpen = false;
        menu.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        return;
      }
      let next = -1;
      if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % options.length;
      else if (event.key === 'ArrowUp') next = index < 0 ? options.length - 1 : (index - 1 + options.length) % options.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = options.length - 1;
      if (next >= 0) {
        event.preventDefault();
        event.stopPropagation();
        focusOption(options[next]);
      }
    });
    body.appendChild(uiRow);
    return body;
  }

  function renderPanel() {
    if (!panelEl) return;
    panelEl.dataset.view = panelView;
    panelAutoInput = null;
    panelAutoState = null;
    panelFlagsInput = null;
    panelFlagsState = null;
    panelUiTrigger = null;
    panelUiMenu = null;
    panelUiMenuOpen = false;
    panelEl.lang = uiLanguage;
    panelEl.dir = uiLanguage === 'ar' ? 'rtl' : 'ltr';
    renderedPanelSig = panelView === 'languages' ? statePanelSignature(lastState) : '';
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
      panelEl.setAttribute('aria-label', t('page.panel.dialogLabel'));
      panelEl.tabIndex = -1;
      ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'contextmenu']
        .forEach((type) => panelEl.addEventListener(type, stopEvents));
      panelEl.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          if (panelUiMenuOpen && panelUiMenu && panelUiTrigger) {
            panelUiMenuOpen = false;
            panelUiMenu.hidden = true;
            panelUiTrigger.setAttribute('aria-expanded', 'false');
            panelUiTrigger.focus({ preventScroll: true });
          } else {
            closePanel(true);
          }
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

  function choosePanelTrack(trackId) {
    if (switching) return;
    const state = lastState;
    if (!state || !Array.isArray(state.tracks) || !state.videoId
      || getVideoIdFromUrl() !== state.videoId) return;
    const track = state.tracks.find((item) => item.id === trackId);
    if (!track) return;
    const raw = lastRawTracks.get(track.id);
    if (!raw) return;
    const player = document.querySelector('#movie_player');
    if (!player) return;
    if (isAdPlaying(player)) {
      showToast(t('page.toast.ad'));
      return;
    }

    const videoId = state.videoId;
    const originalId = state.originalTrackId
      || (state.tracks.find((item) => item.isOriginal) || {}).id
      || null;
    const isOriginalRow = track.id === originalId || Boolean(track.isOriginal);
    const originalRaw = originalId ? (lastRawTracks.get(originalId) || null) : null;

    if (isOriginalRow) {
      // Выбор оригинала в списке — такое же выключение перевода, как клик по
      // красной кнопке: звук возвращается к оригиналу, автозапуск выключается.
      autoEnable = false;
      post({ type: 'SET_AUTO_ENABLE', value: false });
      autoAppliedFor = autoKey(videoId, preferredCode);
      closePanel(true);
      if (state.activeTrackId === track.id) {
        publishState(
          Object.assign({}, state, { autoEnable: false }),
          lastTargetRaw,
          raw,
          false
        );
        return;
      }
      launchSwitch({
        rawTrack: raw,
        expectedId: track.id,
        direction: 'toOriginal',
        auto: false,
        baseState: Object.assign({}, state, { autoEnable: false }),
        targetRaw: lastTargetRaw,
        originalRaw: raw,
      });
      return;
    }

    // Выбор переведённой дорожки сразу включает её и запоминает этот язык
    // как предпочтительный для новых роликов/вкладок.
    const nextLanguage = LANGS.normalizeCode(track.code) || preferredCode;
    const meta = LANGS.getLanguageInfo(nextLanguage);
    const languageChanged = nextLanguage !== preferredCode;
    preferredCode = nextLanguage;
    autoEnable = true;
    if (languageChanged) post({ type: 'SET_LANGUAGE', lang: preferredCode });
    post({ type: 'SET_AUTO_ENABLE', value: true });
    autoAppliedFor = autoKey(videoId, preferredCode);
    closePanel(true);

    const baseState = Object.assign({}, state, {
      preferred: preferredCode,
      preferredName: meta.name,
      preferredShort: meta.short,
      autoEnable: true,
      targetTrackId: track.id,
      tracks: state.tracks.map((item) => Object.assign({}, item, { target: item.id === track.id })),
    });
    if (state.activeTrackId === track.id) {
      publishState(Object.assign({}, baseState, { status: 'active', reason: null }), raw, originalRaw, true);
      return;
    }
    launchSwitch({
      rawTrack: raw,
      expectedId: track.id,
      direction: 'toTranslation',
      auto: false,
      baseState,
      targetRaw: raw,
      originalRaw,
    });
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

  function handleFlagsSettingChange(checked) {
    const next = Boolean(checked);
    if (next === showFlags) {
      syncPanelFlagsSetting();
      return;
    }
    showFlags = next;
    post({ type: 'SET_SHOW_FLAGS', value: showFlags });
    if (lastState) {
      publishState(
        Object.assign({}, lastState, { showFlags }),
        lastTargetRaw,
        lastOriginalRaw,
        false
      );
    }
    syncPanelFlagsSetting();
  }

  function handleUiLanguageChange(next) {
    const normalized = I18N.normalize(next);
    if (normalized === uiLanguage) return;
    uiLanguage = normalized;
    post({ type: 'SET_UI_LANGUAGE', value: uiLanguage });
    hideToast();
    renderControls();
    if (panelOpen) {
      renderPanel();
      focusPanelElement('.yas-ui-picker__trigger');
    }
  }

  /* ── Чтение состояния плеера ───────────────────────────────────────── */

  function refresh(force) {
    if (switching) return;
    lastRawTracks = new Map();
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
    syncPlaybackRate(player, videoId, playerVideoId);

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
    for (const track of tracks) {
      const raw = findRawTrackById(rawTracks, track.id);
      if (raw) lastRawTracks.set(track.id, raw);
    }
    const current = readCurrentAudioInfo(player);
    const activeId = current ? current.id : null;
    const activeTrack = activeId ? tracks.find((track) => track.id === activeId) : null;
    const activeTrackName = (current && current.name) || (activeTrack && activeTrack.name) || null;

    let targetRaw = null;
    let originalRaw = null;
    if (target) {
      targetRaw = lastRawTracks.get(target.id) || null;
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
    if (original) originalRaw = lastRawTracks.get(original.id) || null;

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
      isOriginal: Boolean(track.isOriginal || (original && track.id === original.id)),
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
      showFlags,
      targetTrackId: target ? target.id : null,
      activeTrackId: activeId,
      activeTrackName,
      originalTrackId: original ? original.id : null,
      originalTrackName: original ? (original.name || original.id || null) : null,
      originalTrackCode: original ? original.code : null,
      activeTrackCode: activeTrack ? activeTrack.code : null,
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
      const nextFlags = message.showFlags !== false;
      const nextUi = I18N.normalize(message.uiLanguage);
      const nextPlaybackRate = message.playbackRate == null
        ? null
        : CORE.normalizePlaybackRate(message.playbackRate);
      const hadConfig = configReceived;
      const languageChanged = Boolean(nextLanguage) && nextLanguage !== preferredCode;
      const autoChanged = nextAuto !== autoEnable;
      const flagsChanged = nextFlags !== showFlags;
      const uiChanged = nextUi !== uiLanguage;
      const playbackRateChanged = nextPlaybackRate !== playbackRatePreference;

      if (nextLanguage) preferredCode = nextLanguage;
      autoEnable = nextAuto;
      showFlags = nextFlags;
      uiLanguage = nextUi;
      playbackRatePreference = nextPlaybackRate;
      configReceived = true;

      if (playbackRateChanged) {
        speedAppliedVideoId = '';
        renderSpeedControl();
      }

      // Изменение только настройки автозапуска (например, в другой вкладке)
      // не должно задним числом переключать уже открытые ролики.
      if (hadConfig && !languageChanged && autoChanged) {
        const videoId = getVideoIdFromUrl();
        if (videoId && autoEnable) autoAppliedFor = autoKey(videoId, preferredCode);
      }

      if (panelOpen) {
        if (languageChanged || flagsChanged || uiChanged) renderPanel();
        else syncPanelSetting();
      }
      if (uiChanged) hideToast();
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
  document.addEventListener('pointerdown', onDocumentSpeedPointerDown, true);
  document.addEventListener('ratechange', onDocumentRateChange, true);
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

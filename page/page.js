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
  const SETTINGS_POINTER_CLOSE_MS = 220;
  const SPEED_RAIL_ID = 'yas-speed-rail';
  const QUALITY_RAIL_ID = 'yas-quality-rail';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const UI_ICON_SPECS = Object.freeze({
    flag: {
      viewBox: '0 0 16 16',
      width: '16',
      height: '16',
      children: [
        { tag: 'path', attrs: { d: 'M2.5 2a.75.75 0 0 1 1.5 0v.3C8 .1 10 4.3 14 2v7c-4 2.3-6-1.9-10 .3V14a.75.75 0 0 1-1.5 0Z', fill: 'currentColor' } },
      ],
    },
    minus: {
      viewBox: '0 0 24 24',
      width: '15',
      height: '15',
      children: [
        { tag: 'path', attrs: { d: 'M5 12h14', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round' } },
      ],
    },
    plus: {
      viewBox: '0 0 24 24',
      width: '15',
      height: '15',
      children: [
        { tag: 'path', attrs: { d: 'M12 5v14M5 12h14', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round' } },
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
    lock: {
      viewBox: '0 0 24 24',
      width: '16',
      height: '16',
      children: [
        { tag: 'path', attrs: { d: 'M12 17a2 2 0 0 0 2-2a2 2 0 0 0-2-2a2 2 0 0 0-2 2a2 2 0 0 0 2 2m6-9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2h1V6a5 5 0 0 1 5-5a5 5 0 0 1 5 5v2zm-6-5a3 3 0 0 0-3 3v2h6V6a3 3 0 0 0-3-3', fill: 'currentColor' } },
      ],
    },
    funnel: {
      viewBox: '0 0 24 24',
      width: '18',
      height: '18',
      children: [
        { tag: 'path', attrs: { d: 'M6 13h12v-2H6M3 6v2h18V6M10 18h4v-2h-4z', fill: 'currentColor' } },
      ],
    },
  });

  let preferredCode = LANGS.getDefaultLanguage(navigator.language || 'en');
  let autoEnable = false;
  let showFlags = true;
  let showSpeed = true;
  let showQuality = true;
  let showSound = true;
  let uiLanguage = I18N.DEFAULT;
  let playbackRatePreference = null;
  let configReceived = false;
  let switching = false;

  let lastHref = location.href;
  let navigationAt = Date.now();
  let currentVideo = '';
  let initialAudioHandled = false;
  let pendingOriginalId = '';

  let controlEl = null;
  let toggleBtn = null;
  let controlHost = null;
  let layoutObserver = null;
  let layoutFrame = 0;
  let railEl = null;
  let voiceEl = null;
  let settingsButton = null;
  let speedEl = null;
  let speedToggle = null;
  let speedValueEl = null;
  let speedRail = null;
  let speedMinusBtn = null;
  let speedPlusBtn = null;
  let speedPresetButtons = [];
  let speedLimit = CORE.PLAYBACK_RATE_MAX;
  let speedLimitVideoId = '';
  let sliderLimit = null;
  let localOpen = null;
  let localPinned = false;
  let localHovered = false;
  let localOpenTimer = 0;
  let localCloseTimer = 0;
  let localPending = null;
  let qualityEl = null;
  let qualityToggle = null;
  let qualityValueEl = null;
  let qualityRail = null;
  let qualityOptionsEl = null;
  let qualityPresetButtons = [];
  let qualityPreference = 'auto';
  let actualQuality = 'auto';
  let availableQualities = [];
  let actualPlaybackRate = CORE.PLAYBACK_RATE_DEFAULT;
  let speedAppliedVideoId = '';

  let panelEl = null;
  let panelPlayer = null;
  let panelOpen = false;
  let panelAutoSwitch = null;
  let panelPointerCloseTimer = 0;
  let pointerX = -1;
  let pointerY = -1;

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
      state.autoEnable ? '1' : '0',
      showSpeed ? '1' : '0',
      showQuality ? '1' : '0',
      showSound ? '1' : '0',
      uiLanguage,
      state.targetTrackId || '',
      state.originalTrackId || '',
      state.activeTrackId || '',
      (state.tracks || []).map((track) => [track.id, track.active, track.target, track.isOriginal]),
    ]);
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

  function updateSpeedLimit(player, videoId) {
    // A 3× upsell appears even for signed-out viewers. Only trust available
    // rates or the actual slider range, never the text of menu items.
    let limit = CORE.PLAYBACK_RATE_MAX;
    try {
      const rates = player.getAvailablePlaybackRates?.();
      if (Array.isArray(rates) && rates.some(rate => Number(rate) >= CORE.PREMIUM_RATE_MAX)) {
        limit = CORE.PREMIUM_RATE_MAX;
      }
    } catch (_) {}
    if (speedLimitVideoId !== videoId) sliderLimit = null;
    const slider = player.querySelector('input.ytp-speedslider[type="range"]');
    if (slider?.max) {
      // The native slider disappears when the settings menu closes.
      sliderLimit = Number(slider.max) >= CORE.PREMIUM_RATE_MAX ? CORE.PREMIUM_RATE_MAX : CORE.PLAYBACK_RATE_MAX;
    }
    limit = sliderLimit ?? limit;
    speedLimitVideoId = videoId;
    if (limit === speedLimit) return;
    speedLimit = limit;
    if (playbackRatePreference > CORE.PLAYBACK_RATE_MAX) speedAppliedVideoId = '';
    if (speedRail) buildSpeedPresets(speedRail.querySelector('.yas-local-pop__options'));
    renderSpeedControl();
  }

  function clearLocalOpenTimer() {
    if (localOpenTimer) {
      clearTimeout(localOpenTimer);
      localOpenTimer = 0;
    }
  }

  function clearLocalCloseTimer() {
    if (localCloseTimer) {
      clearTimeout(localCloseTimer);
      localCloseTimer = 0;
    }
  }

  function cancelLocalPopoverTimers() {
    clearLocalOpenTimer();
    clearLocalCloseTimer();
    localPending = null;
  }

  function renderSpeedControl() {
    if (!speedEl || !speedToggle || !speedValueEl) return;
    const normalized = CORE.normalizePlaybackRate(actualPlaybackRate, 1, speedLimit);
    const displayText = speedRateText(actualPlaybackRate);
    if (speedValueEl.textContent !== displayText) speedValueEl.textContent = displayText;

    const toggleLabel = t('page.speed.toggle', { rate: displayText });
    speedToggle.setAttribute('aria-label', toggleLabel);
    speedToggle.title = toggleLabel;
    speedToggle.setAttribute('aria-expanded', String(localOpen === 'speed'));
    speedEl.dataset.open = String(localOpen === 'speed');
    speedEl.dataset.modified = String(Math.abs(normalized - CORE.PLAYBACK_RATE_DEFAULT) > 0.0001);
    if (speedRail) {
      speedRail.setAttribute('aria-label', t('page.speed.group'));
      const headingLabel = speedRail.querySelector('.yas-local-pop__title-label');
      if (headingLabel) headingLabel.textContent = t('page.speed.title');
    }

    if (speedMinusBtn) {
      const target = CORE.stepPlaybackRate(normalized, -1, speedLimit);
      const label = t('page.speed.decrease', { rate: speedRateText(target) });
      speedMinusBtn.disabled = normalized <= CORE.PLAYBACK_RATE_MIN + 0.0001;
      speedMinusBtn.setAttribute('aria-label', label);
      speedMinusBtn.title = label;
    }
    if (speedPlusBtn) {
      const target = CORE.stepPlaybackRate(normalized, 1, speedLimit);
      const label = t('page.speed.increase', { rate: speedRateText(target) });
      speedPlusBtn.disabled = normalized >= speedLimit - 0.0001;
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
            console.warn('[Fast Settings] Could not change playback speed:', error);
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
      console.warn('[Fast Settings] setPlaybackRate failed:', error);
    }
    // Never force an extended speed on the video element if YouTube declines it.
    if (rate > CORE.PLAYBACK_RATE_MAX) {
      if (notify) showToast(t('page.toast.speedError'));
      return false;
    }
    try {
      const video = player.querySelector('video.html5-main-video') || player.querySelector('video');
      if (video) {
        video.playbackRate = rate;
        return true;
      }
    } catch (error) {
      console.warn('[Fast Settings] Could not set video.playbackRate:', error);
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
    actualPlaybackRate = Math.min(playbackRatePreference, speedLimit);
    renderSpeedControl();
    if (!writePlaybackRateToPlayer(player, actualPlaybackRate, false)) {
      syncActualPlaybackRate(player);
      if (playbackRatePreference <= CORE.PLAYBACK_RATE_MAX) speedAppliedVideoId = '';
    }
  }

  function syncPlaybackRate(player, videoId, playerVideoId) {
    if (isAdPlaying(player)) {
      speedAppliedVideoId = '';
      syncActualPlaybackRate(player);
      return;
    }
    updateSpeedLimit(player, videoId);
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
    const normalized = CORE.normalizePlaybackRate(nextRate, 1, speedLimit);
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

  function localPopoverInfo(name) {
    if (name === 'speed') {
      return { root: speedEl, trigger: speedToggle, rail: speedRail };
    }
    if (name === 'quality') {
      return { root: qualityEl, trigger: qualityToggle, rail: qualityRail };
    }
    return null;
  }

  function isFeatureShown(name) {
    if (name === 'speed') return showSpeed;
    if (name === 'quality') return showQuality && !qualityToggle?.disabled;
    return false;
  }

  function renderLocalPopovers() {
    for (const name of ['speed', 'quality']) {
      const info = localPopoverInfo(name);
      if (!info || !info.root) continue;
      const open = localOpen === name;
      info.root.dataset.open = String(open);
      if (info.trigger) info.trigger.setAttribute('aria-expanded', String(open));
      if (info.rail) {
        info.rail.setAttribute('aria-hidden', String(!open));
        info.rail.inert = !open;
      }
    }
  }

  function closeLocalPopover(options) {
    const returnFocus = Boolean(options && options.returnFocus);
    if (!localOpen) return;
    const info = localPopoverInfo(localOpen);
    const active = document.activeElement;
    const focusInside = Boolean(info && info.rail && active && info.rail.contains(active));
    const trigger = info && info.trigger;
    cancelLocalPopoverTimers();
    localOpen = null;
    localPinned = false;
    localHovered = false;
    renderLocalPopovers();
    if (returnFocus && focusInside && trigger) trigger.focus({ preventScroll: true });
  }

  function scheduleLocalPopoverClose() {
    if (!localOpen || localPinned) return;
    clearLocalCloseTimer();
    localCloseTimer = setTimeout(() => {
      localCloseTimer = 0;
      if (!localOpen || localPinned) return;
      localOpen = null;
      localHovered = false;
      renderLocalPopovers();
    }, SPEED_CLOSE_DELAY_MS);
  }

  function onLocalTriggerEnter(name, event) {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    clearLocalCloseTimer();
    if (!isFeatureShown(name) || panelOpen) {
      clearLocalOpenTimer();
      localPending = null;
      return;
    }
    if (localOpen === name) {
      clearLocalOpenTimer();
      localPending = null;
      return;
    }
    // Закреплённый кликом список не перебивается простым наведением.
    if (localOpen && localPinned) return;
    clearLocalOpenTimer();
    localPending = name;
    const from = event.relatedTarget;
    const delay = from instanceof Node && controlEl && controlEl.contains(from)
      ? SPEED_HOVER_INTENT_MS
      : 0;
    const open = () => {
      if (localPending !== name) return;
      localOpenTimer = 0;
      localPending = null;
      if (panelOpen || !isFeatureShown(name)) return;
      if (localOpen && localPinned) return;
      localOpen = name;
      localPinned = false;
      localHovered = true;
      renderLocalPopovers();
    };
    if (delay === 0) open();
    else localOpenTimer = setTimeout(open, delay);
  }

  function onLocalTriggerLeave() {
    clearLocalOpenTimer();
    localPending = null;
    localHovered = false;
    scheduleLocalPopoverClose();
  }

  function onLocalRailEnter() {
    clearLocalCloseTimer();
  }

  function onLocalRailLeave() {
    localHovered = false;
    scheduleLocalPopoverClose();
  }

  function toggleLocalPopover(name, event) {
    event.preventDefault();
    event.stopPropagation();
    cancelLocalPopoverTimers();
    if (localOpen === name) {
      if (!localPinned) {
        localPinned = true;
        renderLocalPopovers();
        return;
      }
      closeLocalPopover({ returnFocus: true });
      return;
    }
    if (panelOpen) closePanel(false);
    localOpen = name;
    localPinned = true;
    localHovered = false;
    renderLocalPopovers();
  }

  function handleLocalKeydown(name, event) {
    event.stopPropagation();
    if (name === 'quality' && localOpen === name && /^Arrow(Up|Down|Left|Right)$/.test(event.key)) {
      event.preventDefault();
      const options = qualityPresetButtons.map(entry => entry.button);
      const index = options.indexOf(document.activeElement);
      const delta = ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1;
      options[(index + delta + options.length) % options.length]?.focus({ preventScroll: true });
      return;
    }
    if (event.key !== 'Escape' || localOpen !== name) return;
    event.preventDefault();
    const info = localPopoverInfo(name);
    const shouldMoveFocus = Boolean(info && info.rail && info.rail.contains(document.activeElement));
    closeLocalPopover({ returnFocus: shouldMoveFocus });
  }

  function onDocumentSpeedPointerDown(event) {
    clearLocalOpenTimer();
    localPending = null;
    if (!localOpen) return;
    const info = localPopoverInfo(localOpen);
    const target = event.target;
    if (info && info.root && target instanceof Node && info.root.contains(target)) return;
    cancelLocalPopoverTimers();
    localOpen = null;
    localPinned = false;
    localHovered = false;
    renderLocalPopovers();
  }

  function onDocumentRateChange(event) {
    const player = document.querySelector('#movie_player');
    if (!player || !(event.target instanceof Node) || !player.contains(event.target)) return;
    syncActualPlaybackRate(player);
  }

  function buildSpeedPresets(options) {
    options.replaceChildren();
    const presets = [];
    // Визуально и по порядку Tab: медленнее внизу, быстрее вверху. Меню
    // растёт вверх от числа, поэтому «быстрее» совпадает с движением вверх.
    const rates = CORE.PLAYBACK_RATE_PRESETS.slice();
    if (speedLimit > 2) rates.push(2.25, 2.5, 2.75, 3);
    for (const preset of rates.reverse()) {
      const button = createEl('button', 'yas-speed__preset');
      button.type = 'button';
      button.dataset.speedAction = 'preset';
      button.dataset.speedValue = String(preset);
      button.setAttribute('aria-pressed', 'false');
      button.appendChild(createEl('span', 'yas-speed__preset-label', speedRateText(preset)));
      const check = createEl('span', 'yas-local-pop__check');
      check.setAttribute('aria-hidden', 'true');
      check.appendChild(createUiIcon('check'));
      button.appendChild(check);
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        changePlaybackRate(preset);
        closeLocalPopover({ returnFocus: true });
      });
      presets.push({ button, value: preset });
      options.appendChild(button);
    }
    speedPresetButtons = presets;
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
    toggle.addEventListener('click', (event) => toggleLocalPopover('speed', event));
    toggle.addEventListener('pointerenter', (event) => onLocalTriggerEnter('speed', event));
    toggle.addEventListener('pointerleave', onLocalTriggerLeave);

    const minus = createEl('button', 'yas-speed__step yas-speed__step--minus');
    minus.type = 'button';
    minus.dataset.speedAction = 'minus';
    minus.appendChild(createUiIcon('minus'));
    minus.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      changePlaybackRate(CORE.stepPlaybackRate(actualPlaybackRate, -1, speedLimit));
    });
    compact.appendChild(minus);

    const plus = createEl('button', 'yas-speed__step yas-speed__step--plus');
    plus.type = 'button';
    plus.dataset.speedAction = 'plus';
    plus.appendChild(createUiIcon('plus'));
    plus.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      changePlaybackRate(CORE.stepPlaybackRate(actualPlaybackRate, 1, speedLimit));
    });

    const rail = createEl('div', 'yas-speed__rail');
    rail.id = SPEED_RAIL_ID;
    rail.setAttribute('role', 'group');
    rail.setAttribute('aria-hidden', 'true');
    rail.inert = true;

    const head = createEl('div', 'yas-local-pop__head');
    const heading = createEl('span', 'yas-local-pop__title');
    heading.appendChild(createEl('span', 'yas-local-pop__title-label', t('page.speed.title')));
    head.appendChild(heading);
    rail.appendChild(head);
    const options = createEl('div', 'yas-local-pop__options');
    rail.appendChild(options);

    buildSpeedPresets(options);

    compact.appendChild(toggle);
    compact.appendChild(plus);
    root.appendChild(compact);
    root.appendChild(rail);
    rail.addEventListener('pointerenter', onLocalRailEnter);
    rail.addEventListener('pointerleave', onLocalRailLeave);
    root.addEventListener('keydown', (event) => handleLocalKeydown('speed', event));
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
    renderSpeedControl();
    renderLocalPopovers();
    return root;
  }

  /* ── Качество видео ─────────────────────────────────────────────────── */

  const QUALITY_LEVEL_INFO = Object.freeze({
    highres: { label: '4320p', hint: '8K' },
    hd2160: { label: '2160p', hint: '4K' },
    hd1440: { label: '1440p', hint: '2K' },
    hd1080: { label: '1080p', hint: 'Full HD' },
    hd720: { label: '720p', hint: 'HD' },
    large: { label: '480p', hint: 'SD' },
    medium: { label: '360p', hint: 'SD' },
    small: { label: '240p', hint: 'SD' },
    tiny: { label: '144p', hint: 'SD' },
  });
  const QUALITY_ORDER = Object.freeze(Object.keys(QUALITY_LEVEL_INFO));

  function qualityDisplayInfo(key) {
    if (!key || key === 'auto') {
      return { key: 'auto', label: t('page.quality.auto'), hint: t('page.quality.autoHint') };
    }
    const info = QUALITY_LEVEL_INFO[key];
    return info
      ? { key, label: info.label, hint: info.hint }
      : { key, label: String(key), hint: '' };
  }

  function syncQualityFromPlayer(player) {
    if (!player) return;
    const duringAd = isAdPlaying(player);
    if (qualityToggle && qualityToggle.disabled !== duringAd) qualityToggle.disabled = duringAd;
    if (duringAd) {
      if (localOpen === 'quality') closeLocalPopover();
      return;
    }
    let levels = [];
    try {
      if (typeof player.getAvailableQualityLevels === 'function') {
        const raw = player.getAvailableQualityLevels();
        if (raw && typeof raw[Symbol.iterator] === 'function') levels = Array.from(raw);
      }
    } catch (_) {}
    levels = levels.map(String)
      .filter((level, index, list) => QUALITY_LEVEL_INFO[level] && list.indexOf(level) === index)
      .sort((a, b) => QUALITY_ORDER.indexOf(a) - QUALITY_ORDER.indexOf(b));
    let nextActual = 'auto';
    try {
      if (typeof player.getPlaybackQuality === 'function') {
        const rawQuality = String(player.getPlaybackQuality() || 'auto');
        if (rawQuality === 'auto' || QUALITY_LEVEL_INFO[rawQuality]) nextActual = rawQuality;
      }
    } catch (_) {}
    const levelsChanged = levels.join('|') !== availableQualities.join('|');
    const actualChanged = nextActual !== actualQuality;
    const previousPreference = qualityPreference;
    // The checked row represents the mode. Auto can still be playing at 720p.
    let mode;
    try {
      mode = player.getPreferredQuality?.() ?? player.getUserPlaybackQualityPreference?.();
    } catch (_) {}
    if (mode === 'auto' || levels.includes(mode)) {
      qualityPreference = mode;
    } else if (actualChanged && qualityPreference !== 'auto') {
      qualityPreference = nextActual;
    }
    availableQualities = levels;
    actualQuality = nextActual;
    if (qualityPreference !== 'auto' && !availableQualities.includes(qualityPreference)) {
      qualityPreference = 'auto';
    }
    if (levelsChanged) buildQualityOptions();
    if (levelsChanged || actualChanged || previousPreference !== qualityPreference) renderQualityControl();
  }

  function buildQualityOptions() {
    if (!qualityOptionsEl) return;
    qualityOptionsEl.replaceChildren();
    qualityPresetButtons = [];
    const keys = ['auto', ...availableQualities];
    for (const key of keys) {
      const info = qualityDisplayInfo(key);
      const button = createEl('button', 'yas-quality__option');
      button.type = 'button';
      button.dataset.quality = key;
      button.setAttribute('aria-pressed', 'false');
      const main = createEl('span', 'yas-quality__option-main');
      main.appendChild(createEl('span', 'yas-quality__option-label', info.label));
      if (info.hint) main.appendChild(createEl('span', 'yas-quality__option-hint', info.hint));
      button.appendChild(main);
      const check = createEl('span', 'yas-local-pop__check');
      check.setAttribute('aria-hidden', 'true');
      check.appendChild(createUiIcon('check'));
      button.appendChild(check);
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        chooseQuality(key);
      });
      qualityPresetButtons.push({ button, key, info });
      qualityOptionsEl.appendChild(button);
    }
  }

  function renderQualityControl() {
    if (!qualityEl || !qualityToggle || !qualityValueEl) return;
    const display = qualityDisplayInfo(actualQuality);
    if (qualityValueEl.textContent !== display.label) qualityValueEl.textContent = display.label;
    const label = t('page.quality.trigger', { value: display.label });
    qualityToggle.setAttribute('aria-label', label);
    qualityToggle.title = label;
    qualityEl.dataset.modified = String(qualityPreference !== 'auto');
    if (qualityRail) {
      qualityRail.setAttribute('aria-label', t('page.quality.choose'));
      const headingLabel = qualityRail.querySelector('.yas-local-pop__title-label');
      if (headingLabel) headingLabel.textContent = t('page.quality.title');
    }
    for (const entry of qualityPresetButtons) {
      const active = entry.key === qualityPreference;
      entry.button.setAttribute('aria-pressed', String(active));
      entry.button.dataset.active = String(active);
      const value = entry.info.key === 'auto'
        ? `${entry.info.label} — ${entry.info.hint}`
        : [entry.info.label, entry.info.hint].filter(Boolean).join(' ');
      entry.button.setAttribute('aria-label', value);
    }
  }

  function applyQualityToPlayer(player, key) {
    if (!player) return false;
    try {
      if (typeof player.setPlaybackQualityRange === 'function') {
        player.setPlaybackQualityRange(key, key);
        return true;
      }
    } catch (error) {
      console.warn('[Fast Settings] Could not change video quality:', error);
    }
    try {
      if (typeof player.setPlaybackQuality === 'function') {
        player.setPlaybackQuality(key);
        return true;
      }
    } catch (error) {
      console.warn('[Fast Settings] Could not change video quality:', error);
    }
    return false;
  }

  function chooseQuality(key) {
    const player = document.querySelector('#movie_player');
    if (!player || isAdPlaying(player)) {
      closeLocalPopover({ returnFocus: true });
      return;
    }
    const previous = qualityPreference;
    qualityPreference = key;
    if (!applyQualityToPlayer(player, key)) {
      qualityPreference = previous;
      renderQualityControl();
      showToast(t('page.toast.qualityError'));
      return;
    }
    syncQualityFromPlayer(player);
    renderQualityControl();
    closeLocalPopover({ returnFocus: true });
  }

  function createQualityControl() {
    const root = createEl('span', 'yas-quality');
    root.dataset.open = 'false';
    root.dataset.modified = 'false';
    const toggle = createEl('button', 'yas-quality__toggle');
    toggle.type = 'button';
    toggle.setAttribute('aria-controls', QUALITY_RAIL_ID);
    toggle.setAttribute('aria-expanded', 'false');
    const value = createEl('span', 'yas-quality__value');
    value.setAttribute('aria-hidden', 'true');
    toggle.appendChild(value);
    toggle.addEventListener('click', (event) => {
      toggleLocalPopover('quality', event);
      if (event.detail !== 0 || localOpen !== 'quality') return;
      const player = document.querySelector('#movie_player');
      if (player?.classList.contains('ytp-autohide')) player.wakeUpControls?.();
      const active = qualityPresetButtons.find(entry => entry.key === qualityPreference);
      (active || qualityPresetButtons[0])?.button.focus({ preventScroll: true });
    });
    toggle.addEventListener('pointerenter', (event) => onLocalTriggerEnter('quality', event));
    toggle.addEventListener('pointerleave', onLocalTriggerLeave);
    root.appendChild(toggle);

    const rail = createEl('div', 'yas-quality__rail');
    rail.id = QUALITY_RAIL_ID;
    rail.setAttribute('role', 'group');
    rail.setAttribute('aria-hidden', 'true');
    rail.inert = true;
    const head = createEl('div', 'yas-local-pop__head');
    const heading = createEl('span', 'yas-local-pop__title');
    heading.appendChild(createEl('span', 'yas-local-pop__title-label', t('page.quality.title')));
    head.appendChild(heading);
    rail.appendChild(head);
    const options = createEl('div', 'yas-local-pop__options');
    rail.appendChild(options);
    rail.addEventListener('pointerenter', onLocalRailEnter);
    rail.addEventListener('pointerleave', onLocalRailLeave);
    root.addEventListener('keydown', (event) => handleLocalKeydown('quality', event));
    root.addEventListener('keyup', stopEvents);
    root.addEventListener('click', stopEvents);
    ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'dblclick', 'contextmenu']
      .forEach((type) => root.addEventListener(type, stopEvents));
    root.appendChild(rail);

    qualityEl = root;
    qualityToggle = toggle;
    qualityValueEl = value;
    qualityRail = rail;
    qualityOptionsEl = options;
    qualityPresetButtons = [];
    buildQualityOptions();
    renderQualityControl();
    renderLocalPopovers();
    return root;
  }

  function createControlGroup() {
    const group = createEl('span', 'yas-control');
    group.dataset.yasState = 'loading';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', t('page.control.ariaLabel'));

    const rail = createEl('span', 'yas-rail');
    const speedControl = createSpeedControl();
    const qualityControl = createQualityControl();

    const voice = createEl('span', 'yas-voice');
    const btn = createEl('button', 'yas-btn');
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
    const checkMark = createEl('span', 'yas-btn__check');
    checkMark.setAttribute('aria-hidden', 'true');
    checkMark.appendChild(createUiIcon('check'));
    const lockMark = createEl('span', 'yas-btn__lock');
    lockMark.setAttribute('aria-hidden', 'true');
    lockMark.appendChild(createUiIcon('lock'));
    const spinner = createEl('span', 'yas-btn__spinner');
    spinner.setAttribute('aria-hidden', 'true');
    const code = createEl('span', 'yas-btn__code');
    btn.appendChild(wave);
    btn.appendChild(checkMark);
    btn.appendChild(lockMark);
    btn.appendChild(spinner);
    btn.appendChild(code);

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
    voice.appendChild(btn);

    const settings = createEl('button', 'yas-settings');
    settings.type = 'button';
    settings.setAttribute('aria-label', t('page.arrow.choose'));
    settings.setAttribute('aria-haspopup', 'dialog');
    settings.setAttribute('aria-expanded', 'false');
    settings.setAttribute('aria-controls', PANEL_ID);
    settings.title = t('page.arrow.choose');
    settings.appendChild(createUiIcon('funnel'));
    settings.addEventListener('click', handleSettingsClick);
    settings.addEventListener('pointerenter', () => {
      cancelSettingsPointerClose();
    });
    settings.addEventListener('pointerleave', () => {
      scheduleSettingsPointerClose();
    });
    ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'dblclick', 'contextmenu']
      .forEach((type) => settings.addEventListener(type, stopEvents));
    settings.addEventListener('keydown', stopEvents);
    settings.addEventListener('keyup', stopEvents);

    rail.append(speedControl, qualityControl, voice, settings);
    group.appendChild(rail);

    toggleBtn = btn;
    voiceEl = voice;
    railEl = rail;
    settingsButton = settings;
    renderControls();
    return group;
  }

  function scheduleRailLayout() {
    if (layoutFrame) return;
    layoutFrame = requestAnimationFrame(() => {
      layoutFrame = 0;
      if (!controlEl?.isConnected) return;
      const player = controlEl.closest('#movie_player');
      const bar = controlEl.closest('.ytp-chrome-controls');
      const right = controlEl.closest('.ytp-right-controls');
      if (!player || !bar || !right || !bar.clientWidth) return;
      const frame = bar.getBoundingClientRect();
      const time = bar.querySelector('.ytp-time-display');
      const timer = time?.getBoundingClientRect();
      // Reserve the untruncated time and the native controls, even if YouTube
      // has already shrunk the timestamp or hidden the duration.
      const leftWidth = timer
        ? Math.max(104, timer.left - frame.left) + Math.max(122, time.scrollWidth)
        : 226;
      const inlineWidth = controlEl.classList.contains('yas-raised') ? 0 : controlEl.offsetWidth;
      const nativeWidth = Math.max(0, right.offsetWidth - inlineWidth);
      const free = frame.width - leftWidth - nativeWidth - 24;
      const steps = showSpeed ? 44 : 0;
      const fullWidth = controlEl.offsetWidth + (controlEl.classList.contains('yas-slim') ? steps : 0);
      const raised = free < fullWidth - steps;
      controlEl.classList.toggle('yas-raised', raised);
      controlEl.classList.toggle('yas-slim', showSpeed && (raised ? frame.width : free) < fullWidth);
      if (raised && controlEl.offsetParent) {
        const parent = controlEl.offsetParent.getBoundingClientRect();
        controlEl.style.setProperty('--yas-lift', Math.ceil(parent.bottom - frame.top + 20) + 'px');
        controlEl.style.setProperty('--yas-edge', Math.ceil(parent.right - frame.right) + 'px');
      }
      const bounds = player.getBoundingClientRect();
      const room = controlEl.getBoundingClientRect().top - bounds.top - 18;
      controlEl.style.setProperty('--yas-room', Math.max(72, Math.floor(room)) + 'px');
      for (const [trigger, menu, anchor] of [[speedEl, speedRail, 0.5], [qualityEl, qualityRail, 1]]) {
        if (!trigger || trigger.hidden) continue;
        const rect = trigger.getBoundingClientRect();
        const x = rect.left + (rect.width - menu.offsetWidth) * anchor;
        menu.style.setProperty('--yas-shift', Math.max(0, bounds.left + 6 - x) + 'px');
      }
      if (panelOpen) positionSettingsPanel();
    });
  }

  function ensureControl(player) {
    const outer = player.querySelector('.ytp-right-controls');
    if (!outer) return false;
    const host = outer.querySelector('.ytp-right-controls-left') || outer;
    if (!controlEl) controlEl = createControlGroup();
    if (controlEl.parentElement !== host) {
      host.insertBefore(controlEl, host.firstElementChild || null);
    }
    if (controlHost !== host) {
      controlHost = host;
      layoutObserver?.disconnect();
      layoutObserver = new ResizeObserver(scheduleRailLayout);
      for (const el of [player, outer, railEl, outer.closest('.ytp-chrome-controls'),
        player.querySelector('.ytp-time-display'), player.querySelector('.ytp-volume-panel')]) {
        if (el) layoutObserver.observe(el);
      }
      scheduleRailLayout();
    }

    if (panelOpen && panelPlayer && panelPlayer !== player) closePanel(false);
    if (panelOpen && panelEl && panelPlayer === player && panelEl.parentElement !== player) {
      player.appendChild(panelEl);
    }
    return true;
  }

  function removeControl() {
    layoutObserver?.disconnect();
    layoutObserver = null;
    cancelAnimationFrame(layoutFrame);
    layoutFrame = 0;
    closePanel(false);
    cancelLocalPopoverTimers();
    localOpen = null;
    localPinned = false;
    localHovered = false;
    if (controlEl) controlEl.remove();
    controlEl = null;
    toggleBtn = null;
    controlHost = null;
    speedLimitVideoId = '';
    sliderLimit = null;
    speedLimit = CORE.PLAYBACK_RATE_MAX;
    railEl = null;
    voiceEl = null;
    settingsButton = null;
    speedEl = null;
    speedToggle = null;
    speedValueEl = null;
    speedRail = null;
    speedMinusBtn = null;
    speedPlusBtn = null;
    speedPresetButtons = [];
    qualityEl = null;
    qualityToggle = null;
    qualityValueEl = null;
    qualityRail = null;
    qualityOptionsEl = null;
    qualityPresetButtons = [];
    availableQualities = [];
    actualQuality = 'auto';
    speedAppliedVideoId = '';
  }

  function renderControls() {
    renderSpeedControl();
    renderQualityControl();
    for (const rail of [speedRail, qualityRail]) {
      if (!rail) continue;
      rail.lang = uiLanguage;
      rail.dir = uiLanguage === 'ar' ? 'rtl' : 'ltr';
    }
    renderLocalPopovers();
    if (controlEl) controlEl.setAttribute('aria-label', t('page.control.ariaLabel'));
    if (!controlEl) return;

    if (speedEl) speedEl.hidden = !showSpeed;
    if (qualityEl) qualityEl.hidden = !showQuality;
    if (voiceEl) voiceEl.hidden = !showSound;
    if (railEl) {
      railEl.classList.toggle('is-bare', !(showSpeed || showQuality || showSound));
      const first = showSpeed ? speedEl : showQuality ? qualityEl : showSound ? voiceEl : settingsButton;
      for (const widget of railEl.children) widget.classList.toggle('is-first', widget === first);
    }
    if (localOpen && !isFeatureShown(localOpen)) {
      cancelLocalPopoverTimers();
      localOpen = null;
      localPinned = false;
      renderLocalPopovers();
    }

    if (settingsButton) {
      const settingsLabel = panelOpen ? t('page.arrow.closeLabel') : t('page.arrow.choose');
      settingsButton.setAttribute('aria-expanded', String(panelOpen));
      settingsButton.setAttribute('aria-label', settingsLabel);
      settingsButton.title = panelOpen ? t('page.arrow.closeTitle') : t('page.arrow.choose');
    }

    if (!toggleBtn || !lastState) return;
    const state = lastState;
    const meta = LANGS.getLanguageInfo(state.preferred || preferredCode);
    let visual = 'unavailable';
    if (state.status === 'loading' || state.status === 'switching') {
      visual = state.status;
    } else if (state.targetTrackId && state.status === 'active') {
      visual = 'active';
    } else if (state.targetTrackId && state.status === 'available') {
      visual = 'available';
    }

    const isDisabled = visual !== 'available' && visual !== 'active';
    const label = tooltipForState(state);

    controlEl.dataset.yasState = visual;
    const player = document.querySelector('#movie_player');
    const liveTranslationActive = visual === 'active'
      || ((visual === 'loading' || visual === 'switching')
        && currentAudioIsPreferredTranslation(player, state.preferred || preferredCode));
    controlEl.dataset.yasActiveTranslation = String(liveTranslationActive);
    toggleBtn.dataset.yasState = visual;
    toggleBtn.disabled = isDisabled;
    toggleBtn.setAttribute('aria-pressed', String(liveTranslationActive));
    toggleBtn.title = label;
    toggleBtn.setAttribute('aria-label', label);

    const codeEl = toggleBtn.querySelector('.yas-btn__code');
    if (codeEl && codeEl.textContent !== meta.short) codeEl.textContent = meta.short;
  }

  function publishState(state, targetRaw, originalRaw, force) {
    lastState = state;
    lastTargetRaw = targetRaw || null;
    lastOriginalRaw = originalRaw || null;
    renderControls();
    if (panelOpen) {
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

  function currentAudioIsPreferredTranslation(player, preferred) {
    const current = readCurrentAudioInfo(player);
    if (!current) return false;
    // An original track can share the preferred language code (for example,
    // an original Russian video with Russian preferred). It is not a
    // translation and must keep the loading/available icon instead of a check.
    if (CORE.isOriginalTrackLabel(current.name) || /\.4$/.test(current.id)) return false;
    const code = CORE.normalizeTrackIdToCode(current.id);
    if (!code) return false;
    return CORE.scoreTrack({
      id: current.id,
      code,
      name: current.name,
      isOriginal: false,
      isAutoDubbed: false,
    }, preferred) > 0;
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
      console.warn('[Fast Settings] Could not switch the audio track:', error);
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

    const state = lastState;
    const player = document.querySelector('#movie_player');
    if (!player) return;
    if (isAdPlaying(player)) {
      showToast(t('page.toast.ad'));
      return;
    }
    if (getVideoIdFromUrl() !== state.videoId) return;

    if (state.status === 'active') {
      if (!lastOriginalRaw || !state.originalTrackId) {
        showToast(t('page.toast.originalMissing'));
        return;
      }
      initialAudioHandled = true;
      launchSwitch({
        rawTrack: lastOriginalRaw,
        expectedId: state.originalTrackId,
        direction: 'toOriginal',
        auto: false,
        baseState: state,
        targetRaw: lastTargetRaw,
        originalRaw: lastOriginalRaw,
      });
      return;
    }

    if (state.status === 'available' && lastTargetRaw && state.targetTrackId) {
      initialAudioHandled = true;
      launchSwitch({
        rawTrack: lastTargetRaw,
        expectedId: state.targetTrackId,
        direction: 'toTranslation',
        auto: false,
        baseState: state,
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
    if (panelAutoSwitch) panelAutoSwitch.setAttribute('aria-checked', String(autoEnable));
  }

  function createPanelHead() {
    const head = createEl('div', 'yas-panel__head');
    const heading = createEl('h2', 'yas-panel__heading',
      t(showSound ? 'page.panel.title.languages' : 'page.panel.title.settings'));
    heading.id = 'yas-panel-title';
    head.appendChild(heading);
    if (!showSound) return head;

    const group = createEl('div', 'yas-style');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', t('page.style.group'));
    for (const mode of ['flags', 'codes']) {
      const label = createEl('label', 'yas-style__option');
      label.title = t('page.style.' + mode);
      const radio = createEl('input', 'yas-style__radio');
      radio.type = 'radio';
      radio.name = 'yas-badge-style';
      radio.value = mode;
      radio.checked = showFlags === (mode === 'flags');
      radio.setAttribute('aria-label', label.title);
      const face = createEl('span', 'yas-style__face');
      face.setAttribute('aria-hidden', 'true');
      const badge = createEl('span', 'yas-style__badge');
      badge.appendChild(mode === 'flags' ? createUiIcon('flag') : createEl('span', 'yas-style__abc', 'ABC'));
      face.appendChild(badge);
      radio.addEventListener('change', () => {
        if (radio.checked) post({ type: 'SET_SHOW_FLAGS', value: mode === 'flags' });
      });
      label.append(radio, face);
      group.appendChild(label);
    }
    head.appendChild(group);
    return head;
  }

  function createTrackBadge(meta) {
    const flag = showFlags && createFlagIcon(meta.flag, 'yas-lang__flag yas-flag');
    if (flag) return flag;
    const code = createEl('span', 'yas-lang__code', meta.short);
    code.setAttribute('aria-hidden', 'true');
    return code;
  }

  function syncBadgeStyle() {
    // Preserve scroll position and keyboard focus when changing only the badges.
    for (const radio of panelEl.querySelectorAll('.yas-style__radio')) {
      radio.checked = showFlags === (radio.value === 'flags');
    }
    for (const row of panelEl.querySelectorAll('.yas-lang')) {
      const badge = row.querySelector('.yas-lang__flag, .yas-lang__code');
      badge.replaceWith(createTrackBadge(LANGS.getLanguageInfo(row.dataset.code)));
    }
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
    btn.tabIndex = active ? 0 : -1;

    btn.appendChild(createTrackBadge(meta));
    const name = createEl('span', 'yas-lang__name', meta.nativeName);
    name.dir = 'auto';
    name.lang = btn.dataset.code;
    btn.appendChild(name);
    if (isOriginal) btn.appendChild(createEl('span', 'yas-lang__tag', t('page.track.originalTag')));

    const check = createEl('span', 'yas-lang__check');
    check.setAttribute('aria-hidden', 'true');
    if (active) check.appendChild(createUiIcon('check'));
    btn.appendChild(check);
    btn.addEventListener('click', () => choosePanelTrack(track.id));
    return btn;
  }

  function createTrackListContent() {
    const state = lastState;
    const tracks = state && Array.isArray(state.tracks) ? state.tracks : [];
    if (tracks.length === 0) {
      const loading = state && state.status === 'loading';
      return createEl(
        'div',
        'yas-langs__empty',
        loading ? t('page.langs.empty.loading') : t('page.langs.empty.none')
      );
    }

    const groups = CORE.splitTracksOriginalFirst(tracks, state.originalTrackId || '');
    const list = createEl('div', 'yas-langs');
    list.setAttribute('role', 'radiogroup');
    list.setAttribute('aria-label', t('page.langs.radiogroup'));

    // Keep every real track, including regional variants. Pin only the exact target.
    const preferred = groups.translations.find(track => track.id === state.targetTrackId);
    const pinned = preferred ? [...groups.original, preferred] : groups.original;
    const rest = groups.translations.filter(track => track !== preferred);
    for (const track of pinned) list.appendChild(createTrackRow(track, state));
    if (pinned.length && rest.length) {
      const divider = createEl('div', 'yas-langs__divider');
      divider.setAttribute('role', 'separator');
      list.appendChild(divider);
    }
    for (const track of rest) list.appendChild(createTrackRow(track, state));
    if (!list.querySelector('[tabindex="0"]')) list.querySelector('.yas-lang').tabIndex = 0;
    list.addEventListener('keydown', event => {
      const rows = Array.from(list.querySelectorAll('.yas-lang'));
      const index = rows.indexOf(event.target);
      if (index < 0) return;
      const next = {
        ArrowUp: (index + rows.length - 1) % rows.length,
        ArrowDown: (index + 1) % rows.length,
        Home: 0, End: rows.length - 1,
      }[event.key];
      if (!Number.isInteger(next)) return;
      event.preventDefault();
      rows[index].tabIndex = -1;
      rows[next].tabIndex = 0;
      rows[next].focus();
    });
    return list;
  }

  function createAutoSetting() {
    const row = createEl('button', 'yas-auto__switch');
    row.type = 'button';
    row.setAttribute('role', 'switch');
    row.setAttribute('aria-checked', String(autoEnable));
    row.append(createEl('span', 'yas-auto__title', t('page.settings.autoplay.title')),
      createEl('span', 'yas-auto__track'));
    row.addEventListener('click', () => handleAutoSettingChange(!autoEnable));
    panelAutoSwitch = row;
    return row;
  }

  function handleWidgetVisibilityChange(feature, checked) {
    const next = Boolean(checked);
    if (feature === 'speed') {
      if (next === showSpeed) return;
      showSpeed = next;
      post({ type: 'SET_SHOW_SPEED', value: showSpeed });
    } else if (feature === 'quality') {
      if (next === showQuality) return;
      showQuality = next;
      post({ type: 'SET_SHOW_QUALITY', value: showQuality });
    } else if (feature === 'sound') {
      if (next === showSound) return;
      showSound = next;
      post({ type: 'SET_SHOW_SOUND', value: showSound });
    } else {
      return;
    }
    renderControls();
    renderPanel();
    if (panelOpen) {
      const selector = `#yas-show-${feature}`;
      const input = panelEl && panelEl.querySelector(selector);
      if (input) input.focus({ preventScroll: true });
    }
  }

  function createDock() {
    const dock = createEl('footer', 'yas-dock');
    dock.setAttribute('aria-label', t('page.widgets.aria'));
    const items = [
      { feature: 'speed', checked: showSpeed, label: t('page.speed.title') },
      { feature: 'quality', checked: showQuality, label: t('page.quality.title') },
      { feature: 'sound', checked: showSound, label: t('page.sound.title') },
    ];
    for (const item of items) {
      const label = createEl('label', 'yas-dock__toggle');
      label.title = item.label;
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.className = 'yas-dock__input';
      input.id = `yas-show-${item.feature}`;
      input.dataset.feature = item.feature;
      input.checked = item.checked;
      input.setAttribute('aria-label', item.label);
      const check = createEl('span', 'yas-dock__check');
      check.setAttribute('aria-hidden', 'true');
      check.appendChild(createUiIcon('check'));
      label.append(input, check, createEl('span', 'yas-dock__text', item.label));
      input.addEventListener('change', () => handleWidgetVisibilityChange(item.feature, input.checked));
      dock.appendChild(label);
    }
    return dock;
  }

  function renderPanel() {
    if (!panelEl) return;
    const focusedTrack = panelEl.contains(document.activeElement) && document.activeElement.dataset.trackId;
    panelAutoSwitch = null;
    panelEl.lang = uiLanguage;
    panelEl.dir = uiLanguage === 'ar' ? 'rtl' : 'ltr';
    renderedPanelSig = statePanelSignature(lastState);
    const parts = [createPanelHead()];
    if (showSound) {
      const body = createEl('div', 'yas-panel__body');
      body.appendChild(createTrackListContent());
      parts.push(body, createAutoSetting());
    }
    panelEl.replaceChildren(...parts, createDock());
    positionSettingsPanel();
    if (focusedTrack) {
      const row = Array.from(panelEl.querySelectorAll('.yas-lang')).find(el => el.dataset.trackId === focusedTrack);
      (row || panelEl).focus({ preventScroll: true });
    }
  }

  function cancelSettingsPointerClose() {
    if (panelPointerCloseTimer) {
      clearTimeout(panelPointerCloseTimer);
      panelPointerCloseTimer = 0;
    }
  }

  function isPointInsideElement(el, x, y) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  function scheduleSettingsPointerClose() {
    if (!panelOpen) return;
    cancelSettingsPointerClose();
    panelPointerCloseTimer = setTimeout(() => {
      panelPointerCloseTimer = 0;
      if (!panelOpen) return;
      // A re-render can make the browser fire pointerleave for a replaced
      // child even though the cursor never left the accordion. Check the
      // last pointer coordinates against the live geometry instead of
      // trusting that transient event or :hover state.
      const overPanel = isPointInsideElement(panelEl, pointerX, pointerY);
      if (overPanel || isPointInsideElement(settingsButton, pointerX, pointerY)) return;
      closePanel(false);
    }, SETTINGS_POINTER_CLOSE_MS);
  }

  function positionSettingsPanel() {
    if (!panelOpen || !panelEl || !panelPlayer || !controlEl) return;
    const pr = panelPlayer.getBoundingClientRect();
    const cr = controlEl.getBoundingClientRect();
    if (!pr.width || !pr.height || !cr.width) return;
    const bottom = Math.max(58, Math.round(pr.bottom - cr.top + 14));
    const space = Math.max(60, Math.floor(pr.height - bottom - 8));
    panelEl.style.bottom = bottom + 'px';
    panelEl.style.maxHeight = Math.min(space, 500) + 'px';
    panelEl.classList.toggle('is-compact', space < 265 || pr.width < 340);
    panelEl.classList.toggle('is-short', space < 160);
  }

  function openPanel() {
    const player = document.querySelector('#movie_player');
    if (!player) return;
    panelOpen = true;
    panelPlayer = player;
    cancelLocalPopoverTimers();
    localOpen = null;
    localPinned = false;
    localHovered = false;
    renderLocalPopovers();
    cancelSettingsPointerClose();

    if (!panelEl) {
      panelEl = createEl('section', 'yas-panel');
      panelEl.id = PANEL_ID;
      panelEl.setAttribute('role', 'dialog');
      panelEl.setAttribute('aria-labelledby', 'yas-panel-title');
      panelEl.setAttribute('aria-label', t('page.panel.dialogLabel'));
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
      panelEl.addEventListener('pointerenter', () => {
        cancelSettingsPointerClose();
      });
      panelEl.addEventListener('pointerleave', () => {
        scheduleSettingsPointerClose();
      });
    }

    if (panelEl.parentElement !== player) player.appendChild(panelEl);
    renderPanel();
    renderControls();
    document.addEventListener('pointerdown', onDocumentPointerDown, true);
    positionSettingsPanel();
    requestAnimationFrame(() => positionSettingsPanel());
    panelEl.focus({ preventScroll: true });
  }

  function closePanel(restoreFocus) {
    if (!panelOpen && !panelEl) return;
    const wasOpen = panelOpen;
    panelOpen = false;
    cancelSettingsPointerClose();
    if (panelEl) panelEl.remove();
    document.removeEventListener('pointerdown', onDocumentPointerDown, true);
    renderControls();
    if (wasOpen && restoreFocus && settingsButton) settingsButton.focus({ preventScroll: true });
  }

  function onDocumentPointerDown(event) {
    if (!panelOpen) return;
    const target = event.target;
    if (panelEl && target instanceof Node && panelEl.contains(target)) return;
    if (controlEl && target instanceof Node && controlEl.contains(target)) return;
    closePanel(false);
  }

  function handleSettingsClick(event) {
    event.preventDefault();
    event.stopPropagation();
    if (panelOpen) {
      closePanel(false);
      return;
    }
    openPanel();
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

    const originalId = state.originalTrackId
      || (state.tracks.find((item) => item.isOriginal) || {}).id
      || null;
    const isOriginalRow = track.id === originalId || Boolean(track.isOriginal);
    const originalRaw = originalId ? (lastRawTracks.get(originalId) || null) : null;

    initialAudioHandled = true;
    if (isOriginalRow) {
      if (state.activeTrackId === track.id) return;
      launchSwitch({
        rawTrack: raw,
        expectedId: track.id,
        direction: 'toOriginal',
        auto: false,
        baseState: state,
        targetRaw: lastTargetRaw,
        originalRaw: raw,
      });
      return;
    }

    // Выбор переведённой дорожки сразу включает её и запоминает этот язык
    // как предпочтительный для новых роликов/вкладок.
    const nextLanguage = LANGS.normalizeCode(track.code) || preferredCode;
    const meta = LANGS.getLanguageInfo(nextLanguage);
    preferredCode = nextLanguage;
    post({ type: 'SET_LANGUAGE', lang: preferredCode });

    const baseState = Object.assign({}, state, {
      preferred: preferredCode,
      preferredName: meta.name,
      preferredShort: meta.short,
      autoEnable,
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

    // The switch sets policy for future videos only.
    initialAudioHandled = true;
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
    if (panelOpen) focusPanelElement('.yas-auto__switch');
  }

  function refresh(force) {
    if (switching) return;
    lastRawTracks = new Map();
    if (location.href !== lastHref) {
      lastHref = location.href;
      navigationAt = Date.now();
      hideToast();
      closePanel(false);
      closeLocalPopover();
    }

    const videoId = getVideoIdFromUrl();
    if (currentVideo !== videoId) {
      currentVideo = videoId;
      navigationAt = Date.now();
      pendingOriginalId = '';
      initialAudioHandled = false;
      qualityPreference = 'auto';
    }
    if (!videoId) {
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
    syncQualityFromPlayer(player);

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

    // Apply the startup choice just once per video. Wait for a real track,
    // the saved preferences and the end of any pre-roll before touching audio.
    // The original can arrive before the rest of the list. A native change
    // while waiting for a dub takes precedence over our startup preference.
    if (pendingOriginalId && ((activeId && activeId !== pendingOriginalId)
      || Date.now() - navigationAt >= NO_DATA_GRACE_MS)) {
      initialAudioHandled = true;
      pendingOriginalId = '';
    }
    if (configReceived && !initialAudioHandled && activeTrack && !isAdPlaying(player)) {
      const translate = autoEnable && Boolean(targetRaw);
      const desired = translate ? target : original;
      const rawTrack = translate ? targetRaw : originalRaw;
      if (desired && rawTrack) {
        const waitForDub = autoEnable && !translate && activeId === desired.id
          && Date.now() - navigationAt < NO_DATA_GRACE_MS;
        pendingOriginalId = waitForDub ? desired.id : '';
        initialAudioHandled = !waitForDub;
        if (activeId !== desired.id) {
          launchSwitch({
            rawTrack, expectedId: desired.id,
            direction: translate ? 'toTranslation' : 'toOriginal',
            auto: true, baseState: state, targetRaw, originalRaw,
          });
          return;
        }
      }
    }

    if (panelOpen) positionSettingsPanel();
    publishState(state, targetRaw, originalRaw, Boolean(force));
  }

  function onNavigationSignal() {
    lastHref = location.href;
    navigationAt = Date.now();
    hideToast();
    closePanel(false);
    closeLocalPopover();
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
      const nextShowSpeed = message.showSpeed !== false;
      const nextShowQuality = message.showQuality !== false;
      const nextShowSound = message.showSound !== false;
      const nextPlaybackRate = message.playbackRate == null
        ? null
        : CORE.normalizePlaybackRate(message.playbackRate, 1, CORE.PREMIUM_RATE_MAX);
      const hadConfig = configReceived;
      const languageChanged = Boolean(nextLanguage) && nextLanguage !== preferredCode;
      const autoChanged = nextAuto !== autoEnable;
      const flagsChanged = nextFlags !== showFlags;
      const uiChanged = nextUi !== uiLanguage;
      const visibilityChanged = nextShowSpeed !== showSpeed
        || nextShowQuality !== showQuality
        || nextShowSound !== showSound;
      const playbackRateChanged = nextPlaybackRate !== playbackRatePreference;

      if (nextLanguage) preferredCode = nextLanguage;
      autoEnable = nextAuto;
      showFlags = nextFlags;
      uiLanguage = nextUi;
      showSpeed = nextShowSpeed;
      showQuality = nextShowQuality;
      showSound = nextShowSound;
      playbackRatePreference = nextPlaybackRate;
      configReceived = true;

      if (playbackRateChanged) {
        speedAppliedVideoId = '';
        renderSpeedControl();
      }

      if (hadConfig && (languageChanged || autoChanged) && currentVideo) initialAudioHandled = true;

      if (panelOpen) {
        if (languageChanged || uiChanged || visibilityChanged || autoChanged) renderPanel();
        else {
          if (flagsChanged) syncBadgeStyle();
          syncPanelSetting();
        }
      }
      if (visibilityChanged || uiChanged) renderControls();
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
  window.addEventListener('resize', () => {
    scheduleRailLayout();
    if (panelOpen) positionSettingsPanel();
  }, { passive: true });
  document.addEventListener('pointerdown', onDocumentSpeedPointerDown, true);
  document.addEventListener('ratechange', onDocumentRateChange, true);
  document.addEventListener('pointermove', (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!panelOpen) return;
    const overPanel = isPointInsideElement(panelEl, pointerX, pointerY);
    const overFunnel = isPointInsideElement(settingsButton, pointerX, pointerY);
    if (overPanel || overFunnel) {
      if (panelPointerCloseTimer) cancelSettingsPointerClose();
      return;
    }
    if (!panelPointerCloseTimer) scheduleSettingsPointerClose();
  }, true);
  document.addEventListener('pointerdown', (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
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

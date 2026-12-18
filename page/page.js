(function startPage() {
  'use strict';

  if (globalThis.__YASAudioSwitchPageLoaded) return;
  globalThis.__YASAudioSwitchPageLoaded = true;

  const LANGS = globalThis.YASLanguages;
  const CORE = globalThis.YASCore;
  if (!LANGS || !CORE) return;

  const CHANNEL = 'yt-audio-switch:v1';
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

  let preferredCode = LANGS.getDefaultLanguage(navigator.language || 'en');
  let switching = false;
  let lastHref = location.href;
  let navigationAt = Date.now();
  let button = null;
  let buttonHost = null;
  let toastEl = null;
  let toastTimer = 0;
  let lastState = null;
  let lastTargetRaw = null;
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

  function emptyState(status, reason, videoId) {
    const meta = LANGS.getLanguageInfo(preferredCode);
    return {
      status,
      reason: reason || null,
      preferred: preferredCode,
      preferredName: meta.name,
      preferredShort: meta.short,
      targetTrackId: null,
      activeTrackId: null,
      activeTrackName: null,
      tracks: [],
      videoId: videoId || '',
    };
  }

  function tooltipForState(state) {
    const name = state.preferredName
      || LANGS.getLanguageInfo(state.preferred || preferredCode).name;
    if (state.status === 'loading') return 'Проверяем доступные переводы…';
    if (state.status === 'switching') return 'Переключаем звуковую дорожку…';
    if (state.status === 'active') return `Перевод на «${name}» включён`;
    if (state.status === 'available') return `Включить перевод на «${name}»`;
    if (state.reason === 'no-data') {
      return 'Не удалось проверить доступные переводы. Обновите страницу.';
    }
    return `Перевод на «${name}» недоступен для этого видео`;
  }

  function createButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ytp-button yas-btn';
    btn.dataset.yasState = 'loading';
    btn.disabled = true;
    btn.title = 'Проверяем доступные переводы…';
    btn.setAttribute('aria-label', btn.title);

    // Только DOM API, без строковой HTML-разметки: YouTube включает
    // Trusted Types (require-trusted-types-for 'script'), и такие присваивания
    // в MAIN-мире были бы заблокированы.
    const pill = document.createElement('span');
    pill.className = 'yas-btn__pill';
    pill.setAttribute('aria-hidden', 'true');

    const wave = document.createElement('span');
    wave.className = 'yas-btn__wave';
    for (let index = 0; index < 4; index += 1) wave.appendChild(document.createElement('i'));

    const code = document.createElement('span');
    code.className = 'yas-btn__code';

    const mark = document.createElement('span');
    mark.className = 'yas-btn__mark';

    pill.appendChild(wave);
    pill.appendChild(code);
    pill.appendChild(mark);
    btn.appendChild(pill);

    btn.addEventListener('click', handleButtonClick);

    const stop = (event) => event.stopPropagation();
    ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'dblclick', 'contextmenu']
      .forEach((type) => btn.addEventListener(type, stop));
    btn.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (!btn.disabled) btn.click();
      }
    });
    btn.addEventListener('keyup', stop);
    return btn;
  }

  function createMarkIcon(kind) {
    if (kind === 'loading') {
      const spinner = document.createElement('span');
      spinner.className = 'yas-btn__spinner';
      spinner.setAttribute('aria-hidden', 'true');
      return spinner;
    }
    const spec = MARK_ICON_SPECS[kind];
    if (!spec) return null;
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

  function ensureButton(player, controls) {
    if (!button) button = createButton();
    const anchor = controls.querySelector('.ytp-settings-button');
    const alreadyPlaced = button.parentElement === controls
      && (!anchor || button.nextElementSibling === anchor);
    if (!alreadyPlaced) {
      controls.insertBefore(button, anchor && anchor.parentElement === controls ? anchor : null);
    }
    buttonHost = controls;
  }

  function removeButton() {
    if (button) button.remove();
    button = null;
    buttonHost = null;
  }

  function renderButton() {
    if (!button || !lastState) return;
    const state = lastState;
    const meta = LANGS.getLanguageInfo(state.preferred || preferredCode);
    let visual = 'loading';
    if (state.status === 'available') visual = 'available';
    else if (state.status === 'active') visual = 'active';
    else if (state.status === 'unavailable') visual = 'unavailable';
    else if (state.status === 'switching') visual = 'switching';

    const isDisabled = visual !== 'available' && visual !== 'active';
    const label = tooltipForState(state);
    button.dataset.yasState = visual;
    button.disabled = isDisabled;
    button.title = label;
    button.setAttribute('aria-label', label);

    const codeEl = button.querySelector('.yas-btn__code');
    if (codeEl && codeEl.textContent !== meta.short) codeEl.textContent = meta.short;
    const markEl = button.querySelector('.yas-btn__mark');
    if (markEl) {
      const iconName = visual === 'switching' ? 'loading' : visual;
      if (markEl.dataset.icon !== iconName) {
        markEl.dataset.icon = iconName;
        markEl.replaceChildren();
        const icon = createMarkIcon(iconName);
        if (icon) markEl.appendChild(icon);
      }
    }
  }

  function publishState(state, targetRaw, force) {
    lastState = state;
    lastTargetRaw = targetRaw || null;
    renderButton();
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
      toastEl = document.createElement('div');
      toastEl.className = 'yas-toast';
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

  async function handleButtonClick(event) {
    event.preventDefault();
    event.stopPropagation();
    if (switching || !lastState) return;

    const state = lastState;
    if (state.status === 'active') {
      showToast('Перевод уже включён');
      return;
    }
    if (state.status !== 'available' || !lastTargetRaw) return;

    const player = document.querySelector('#movie_player');
    if (!player) return;
    if (player.classList.contains('ad-showing')) {
      showToast('Во время рекламы переключить дорожку нельзя');
      return;
    }

    const targetRaw = lastTargetRaw;
    const targetId = state.targetTrackId;
    const clickedVideoId = getVideoIdFromUrl();
    switching = true;
    publishState(Object.assign({}, state, { status: 'switching', reason: null }), targetRaw, true);

    try {
      if (typeof player.setAudioTrack !== 'function') {
        throw new Error('setAudioTrack is unavailable');
      }
      await player.setAudioTrack(targetRaw);
      const confirmed = await waitForActiveTrack(player, targetId, SWITCH_CONFIRM_TIMEOUT_MS);
      if (!confirmed) throw new Error('Player did not confirm the selected audio track');
      if (getVideoIdFromUrl() === clickedVideoId) {
        const meta = LANGS.getLanguageInfo(preferredCode);
        showToast(`Включён перевод: ${meta.name}`);
      }
    } catch (error) {
      console.warn('[Дубляж] Не удалось переключить звуковую дорожку:', error);
      if (getVideoIdFromUrl() === clickedVideoId) {
        showToast('Не удалось включить перевод. Попробуйте ещё раз.');
      }
    } finally {
      switching = false;
      refresh(true);
    }
  }

  function refresh(force) {
    if (switching) return;
    if (location.href !== lastHref) {
      lastHref = location.href;
      navigationAt = Date.now();
      hideToast();
    }

    const videoId = getVideoIdFromUrl();
    if (!videoId) {
      removeButton();
      publishState(emptyState('idle', 'not-watch', ''), null, Boolean(force));
      return;
    }

    const player = document.querySelector('#movie_player');
    const controls = player ? player.querySelector('.ytp-right-controls') : null;
    if (!player || !controls) {
      removeButton();
      publishState(emptyState('loading', 'no-player', videoId), null, Boolean(force));
      return;
    }
    ensureButton(player, controls);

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
        Boolean(force)
      );
      return;
    }

    const target = CORE.pickTargetTrack(tracks, preferredCode);
    const current = readCurrentAudioInfo(player);
    const activeId = current ? current.id : null;
    const activeTrack = activeId ? tracks.find((track) => track.id === activeId) : null;
    const activeTrackName = (current && current.name) || (activeTrack && activeTrack.name) || null;

    let targetRaw = null;
    if (target) {
      for (const rawTrack of rawTracks) {
        try {
          const info = rawTrack.getLanguageInfo();
          if (info && info.id === target.id) {
            targetRaw = rawTrack;
            break;
          }
        } catch (_) {}
      }
      if (!targetRaw) {
        // Дорожка есть в нормализованном списке, но сам объект игрока недоступен.
        // Не показываем активную кнопку, которой нельзя воспользоваться.
        const timedOut = Date.now() - navigationAt >= NO_DATA_GRACE_MS;
        publishState(
          emptyState(timedOut ? 'unavailable' : 'loading', 'no-data', videoId),
          null,
          Boolean(force)
        );
        return;
      }
    }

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
      targetTrackId: target ? target.id : null,
      activeTrackId: activeId,
      activeTrackName,
      tracks: publicTracks,
      videoId,
    };
    publishState(state, targetRaw, Boolean(force));
  }

  function onNavigationSignal() {
    lastHref = location.href;
    navigationAt = Date.now();
    hideToast();
    refresh(true);
  }

  function onPageMessage(event) {
    if (event.source !== window) return;
    const message = event.data;
    if (!message || message.channel !== CHANNEL || message.source !== 'bridge') return;
    if (message.type === 'CONFIG') {
      const next = LANGS.normalizeCode(message.lang);
      if (next) {
        preferredCode = next;
        refresh(true);
      }
    } else if (message.type === 'PING') {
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

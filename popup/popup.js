(function startPopup() {
  'use strict';

  const LANGS = globalThis.YASLanguages;
  const FLAGS = globalThis.YASFlags || {};
  if (!LANGS) return;

  const STORAGE_KEY = 'preferredLanguage';
  const POLL_INTERVAL_MS = 650;
  const PENDING_TIMEOUT_MS = 2600;

  const MARK_ICONS = Object.freeze({
    available: '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M3.4 2.3a.7.7 0 0 1 1.05-.6l5.2 3.7a.7.7 0 0 1 0 1.2l-5.2 3.7A.7.7 0 0 1 3.4 9.7V2.3Z" fill="currentColor"/></svg>',
    active: '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2.2 6.3 4.8 8.8 9.8 3.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    unavailable: '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><rect x="2.4" y="5.3" width="7.2" height="5.2" rx="1.4" fill="currentColor"/><path d="M4.1 5.3V4a1.9 1.9 0 0 1 3.8 0v1.3" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
    loading: '<span class="preview-spinner" aria-hidden="true"></span>',
    idle: '',
  });

  const elements = {};
  const elementIds = [
    'languageButton',
    'languageMenu',
    'languageValue',
    'selectedFlag',
    'selectedCode',
    'autoNote',
    'statusCard',
    'statusChip',
    'statusCode',
    'statusTitle',
    'statusText',
    'buttonPreview',
    'previewCode',
    'previewMark',
    'statusFootnote',
    'trackCount',
    'trackList',
    'tracksEmpty',
    'footerCode',
  ];

  let defaultLanguage = 'en';
  let otherGroup = null;
  let selectedCode = 'en';
  let pendingCode = null;
  let bridgeState = null;
  let reachable = false;
  let activeTab = null;
  let refreshInFlight = false;
  let refreshAgain = false;
  let pollTimer = 0;
  let lastTracksKey = '';
  let lastEmptyKey = '';
  let menuOpen = false;
  let popupShowFlags = true;
  const optionByCode = new Map();

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function setText(node, text) {
    if (node && node.textContent !== text) node.textContent = text;
  }

  function normalize(value) {
    return LANGS.normalizeCode(value);
  }

  function flagSource(language) {
    return FLAGS[language.flag] || FLAGS._generic || '';
  }

  function defaultFromBrowser() {
    let locale = '';
    try {
      locale = chrome.i18n.getUILanguage();
    } catch (_) {}
    return LANGS.getDefaultLanguage(locale || navigator.language || 'en');
  }

  function parseUrl(raw) {
    try {
      return new URL(raw);
    } catch (_) {
      return null;
    }
  }

  function isSupportedYoutubeUrl(raw) {
    const url = parseUrl(raw);
    if (!url) return false;
    const host = url.hostname.toLowerCase();
    return host === 'www.youtube.com' || host === 'youtube.com';
  }

  function isShortsUrl(raw) {
    const url = parseUrl(raw);
    return Boolean(url && url.pathname.startsWith('/shorts/'));
  }

  /* ── Preferred-language picker: native names and flags ─────────────── */

  function optionList() {
    return Array.from(optionByCode.values()).filter((option) => option.isConnected);
  }

  function setMenuOpen(open, focusButton) {
    menuOpen = Boolean(open);
    elements.languageMenu.hidden = !menuOpen;
    elements.languageButton.setAttribute('aria-expanded', String(menuOpen));
    if (menuOpen) {
      const current = optionByCode.get(selectedCode) || optionList()[0];
      if (current) {
        current.focus({ preventScroll: true });
        if (typeof current.scrollIntoView === 'function') current.scrollIntoView({ block: 'nearest' });
      }
    } else if (focusButton) {
      elements.languageButton.focus({ preventScroll: true });
    }
  }

  function createOption(language) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'lang-option';
    option.dataset.code = language.code;
    option.dataset.flag = language.flag || '_generic';
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');

    const flag = document.createElement('img');
    flag.className = 'flag';
    flag.src = flagSource(language);
    flag.dataset.flag = language.flag || '_generic';
    flag.alt = '';
    flag.width = 22;
    flag.height = 16;
    flag.draggable = false;
    flag.setAttribute('aria-hidden', 'true');
    option.appendChild(flag);

    const code = document.createElement('span');
    code.className = 'lang-option__code';
    code.setAttribute('aria-hidden', 'true');
    code.textContent = language.short;
    option.appendChild(code);

    const name = document.createElement('span');
    name.className = 'lang-option__name';
    name.textContent = language.nativeName || language.name;
    name.lang = language.code.split('-')[0];
    option.appendChild(name);

    const check = document.createElement('span');
    check.className = 'lang-option__check';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';
    option.appendChild(check);
    option.addEventListener('click', () => {
      if (pendingCode) return;
      setMenuOpen(false, false);
      onLanguageChange(language.code);
    });
    optionByCode.set(language.code, option);
    return option;
  }

  function ensureOption(code) {
    if (!code) return;
    if (optionByCode.has(code)) return;
    const option = createOption(LANGS.getLanguageInfo(code));
    (otherGroup || elements.languageMenu).appendChild(option);
  }

  function setSelectCode(code) {
    ensureOption(code);
    const info = LANGS.getLanguageInfo(code);
    setText(elements.languageValue, info.nativeName || info.name);
    setText(elements.selectedCode, info.short);
    elements.selectedFlag.src = flagSource(info);
    elements.selectedFlag.dataset.flag = info.flag || '_generic';
    for (const [optionCode, option] of optionByCode) {
      option.setAttribute('aria-selected', String(optionCode === code));
    }
  }

  function createGroup(labelText) {
    const group = document.createElement('div');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', labelText);
    const label = document.createElement('div');
    label.className = 'language-menu__label';
    label.setAttribute('aria-hidden', 'true');
    label.textContent = labelText;
    group.appendChild(label);
    return group;
  }

  function buildLanguageControls() {
    optionByCode.clear();
    elements.languageMenu.replaceChildren();
    const popularGroup = createGroup('Popular');
    otherGroup = createGroup('More languages');

    for (const language of LANGS.LANGUAGES) {
      const option = createOption(language);
      (language.popular ? popularGroup : otherGroup).appendChild(option);
    }
    elements.languageMenu.appendChild(popularGroup);
    elements.languageMenu.appendChild(otherGroup);
    ensureOption(selectedCode);
    setSelectCode(selectedCode);

    elements.languageButton.addEventListener('click', () => {
      if (pendingCode) return;
      setMenuOpen(!menuOpen, false);
    });
    elements.languageButton.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        setMenuOpen(true, false);
      } else if (event.key === 'Escape' && menuOpen) {
        event.preventDefault();
        setMenuOpen(false, true);
      }
    });
    elements.languageMenu.addEventListener('keydown', (event) => {
      const options = optionList();
      const index = options.indexOf(document.activeElement);
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false, true);
        return;
      }
      let next = -1;
      if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % options.length;
      else if (event.key === 'ArrowUp') next = index <= 0 ? options.length - 1 : index - 1;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = options.length - 1;
      if (next >= 0 && options[next]) {
        event.preventDefault();
        options[next].focus({ preventScroll: true });
        if (typeof options[next].scrollIntoView === 'function') options[next].scrollIntoView({ block: 'nearest' });
      }
    });
    document.addEventListener('pointerdown', (event) => {
      if (!menuOpen) return;
      const target = event.target;
      if (elements.languageMenu.contains(target) || elements.languageButton.contains(target)) return;
      setMenuOpen(false, false);
    });
  }

  /* ── Status views (English UI, native language names in track rows) ── */

  function previewLoadingView(code) {
    const meta = LANGS.getLanguageInfo(code);
    return {
      statusCard: 'loading',
      chip: 'checking',
      code: meta.short,
      title: 'Checking audio tracks…',
      text: `Looking for a ${meta.name} translation among this video's audio tracks.`,
      preview: 'loading',
      note: 'checking',
      tracks: [],
      emptyText: 'Waiting for the player to return its audio tracks…',
    };
  }

  function outsideView(code) {
    const meta = LANGS.getLanguageInfo(code);
    return {
      statusCard: 'idle',
      chip: 'waiting',
      code: meta.short,
      title: 'Open a video',
      text: 'Open a video on YouTube. The translation button will appear in the player, just left of Autoplay.',
      preview: 'idle',
      note: 'waiting for a video',
      tracks: [],
      emptyText: 'Audio tracks will appear here when you open a video on YouTube.',
    };
  }

  function refreshNeededView(code) {
    const meta = LANGS.getLanguageInfo(code);
    return {
      statusCard: 'error',
      chip: 'refresh needed',
      code: meta.short,
      title: 'Refresh this tab',
      text: 'The extension connects to the player after you reload the YouTube page. Your language is saved — the button will appear right away.',
      preview: 'idle',
      note: 'after reload',
      tracks: [],
      emptyText: 'Reload the YouTube page to see this video\'s audio tracks here.',
    };
  }

  function connectingView(code) {
    const meta = LANGS.getLanguageInfo(code);
    return {
      statusCard: 'loading',
      chip: 'connecting',
      code: meta.short,
      title: 'Connecting to the player…',
      text: 'One moment — we will check which translations this video offers.',
      preview: 'loading',
      note: 'checking',
      tracks: [],
      emptyText: 'Waiting for the player to return its audio tracks…',
    };
  }

  function viewFromBridgeState(state, code, tabUrl) {
    const meta = LANGS.getLanguageInfo(code);
    const name = state.preferredName || meta.name;
    const short = state.preferredShort || meta.short;
    const tracks = Array.isArray(state.tracks) ? state.tracks : [];
    const status = state.status;

    if (status === 'idle') {
      if (isShortsUrl(tabUrl)) {
        return {
          statusCard: 'idle',
          chip: 'waiting',
          code: short,
          title: 'Open a regular video',
          text: 'Shorts are not supported yet. Open a regular YouTube video — the button will appear in the player, just left of Autoplay.',
          preview: 'idle',
          note: 'waiting for a video',
          tracks: [],
          emptyText: 'On Shorts the button does not appear yet. Open a regular YouTube video.',
        };
      }
      return outsideView(code);
    }

    if (status === 'loading') {
      return {
        statusCard: 'loading',
        chip: 'checking',
        code: short,
        title: 'Checking audio tracks…',
        text: `Looking for a ${name} translation among this video's audio tracks.`,
        preview: 'loading',
        note: 'checking',
        tracks,
        emptyText: 'Waiting for the player to return its audio tracks…',
      };
    }

    if (status === 'switching') {
      return {
        statusCard: 'loading',
        chip: 'switching',
        code: short,
        title: 'Switching audio…',
        text: `Turning on the ${name} track.`,
        preview: 'loading',
        note: 'one moment…',
        tracks,
        emptyText: 'Waiting for the player to return its audio tracks…',
      };
    }

    if (status === 'available') {
      return {
        statusCard: 'available',
        chip: 'available',
        code: short,
        title: 'Translation available',
        text: `Click the player button to hear this video in ${name}.`,
        preview: 'available',
        note: 'one click',
        tracks,
        emptyText: 'YouTube did not return any audio tracks.',
      };
    }

    if (status === 'active') {
      return {
        statusCard: 'active',
        chip: 'on air',
        code: short,
        title: 'Translation is on',
        text: 'You are hearing a translated track. Click the player button again to return to the original audio.',
        preview: 'active',
        note: 'playing now',
        tracks,
        emptyText: 'YouTube did not return any audio tracks.',
      };
    }

    if (status === 'unavailable' && state.reason === 'no-track') {
      return {
        statusCard: 'unavailable',
        chip: 'unavailable',
        code: short,
        title: 'No translation yet',
        text: `This video does not offer a ${name} audio track. The player button is locked.`,
        preview: 'unavailable',
        note: 'button locked',
        tracks,
        emptyText: 'No audio tracks were found for this video.',
      };
    }

    return {
      statusCard: 'unavailable',
      chip: 'no data',
      code: short,
      title: 'Audio tracks unavailable',
      text: 'The player did not return its audio tracks. Try refreshing the page or restarting the video.',
      preview: 'unavailable',
      note: 'button locked',
      tracks,
      emptyText: 'The player did not send any audio tracks. Try refreshing the page.',
    };
  }

  function computeView() {
    if (pendingCode) return previewLoadingView(pendingCode);
    const code = selectedCode;
    const tabUrl = activeTab && activeTab.url ? activeTab.url : '';

    if (!activeTab) return outsideView(code);
    if (tabUrl && !isSupportedYoutubeUrl(tabUrl)) return outsideView(code);
    if (!tabUrl && !reachable) return outsideView(code);

    if (bridgeState && (!bridgeState.preferred || bridgeState.preferred === selectedCode)) {
      return viewFromBridgeState(bridgeState, code, tabUrl);
    }
    if (reachable) return connectingView(code);
    return refreshNeededView(code);
  }

  function renderTracks(tracks, emptyText) {
    const key = JSON.stringify(tracks);
    if (key === lastTracksKey && emptyText === lastEmptyKey) return;
    lastTracksKey = key;
    lastEmptyKey = emptyText;

    const previousScroll = elements.trackList.scrollTop;
    const fragment = document.createDocumentFragment();
    for (const track of tracks) {
      const meta = LANGS.getLanguageInfo(track.code);
      const isOriginal = Boolean(track.isOriginal || (bridgeState && bridgeState.originalTrackId === track.id));
      const item = document.createElement('li');
      item.className = 'track';
      item.dataset.code = LANGS.normalizeCode(track.code);
      item.dataset.trackId = track.id;
      item.dataset.original = String(isOriginal);
      item.dataset.target = String(Boolean(track.target));
      item.dataset.active = String(Boolean(track.active));

      const flagWrap = document.createElement('span');
      flagWrap.className = 'track__flag-wrap';
      flagWrap.setAttribute('aria-hidden', 'true');
      const flag = document.createElement('img');
      flag.className = 'flag track__flag';
      flag.src = flagSource(meta);
      flag.dataset.flag = meta.flag || '_generic';
      flag.alt = '';
      flag.width = 23;
      flag.height = 17;
      flag.draggable = false;
      flagWrap.appendChild(flag);

      const code = document.createElement('span');
      code.className = 'track__code';
      code.setAttribute('aria-hidden', 'true');
      code.textContent = meta.short;
      flagWrap.appendChild(code);

      const name = document.createElement('span');
      name.className = 'track__name';
      name.textContent = meta.nativeName || meta.name || track.name || 'Audio track';
      name.lang = (track.code || '').split('-')[0];
      name.title = name.textContent;

      item.appendChild(flagWrap);
      item.appendChild(name);

      const badgeText = track.active ? 'now' : (track.target ? 'target' : (isOriginal ? 'original' : ''));
      if (badgeText) {
        const badge = document.createElement('span');
        badge.className = 'track__badge';
        badge.textContent = badgeText;
        item.appendChild(badge);
      }
      fragment.appendChild(item);
    }

    elements.trackList.replaceChildren(fragment);
    elements.trackList.hidden = tracks.length === 0;
    elements.tracksEmpty.hidden = tracks.length > 0;
    setText(elements.tracksEmpty, emptyText);
    setText(elements.trackCount, String(tracks.length).padStart(2, '0'));
    elements.trackList.scrollTop = previousScroll;
  }

  function render() {
    const view = computeView();
    const displayCode = pendingCode || selectedCode;
    const selectDisabled = Boolean(pendingCode);
    document.documentElement.dataset.flags = popupShowFlags ? 'on' : 'off';
    if (pendingCode && menuOpen) setMenuOpen(false, false);
    if (elements.languageButton.disabled !== selectDisabled) {
      elements.languageButton.disabled = selectDisabled;
    }
    setSelectCode(displayCode);

    elements.statusCard.dataset.status = view.statusCard;
    setText(elements.statusChip, view.chip);
    setText(elements.statusCode, view.code);
    setText(elements.previewCode, view.code);
    setText(elements.footerCode, view.code);
    setText(elements.statusTitle, view.title);
    setText(elements.statusText, view.text);
    setText(elements.statusFootnote, view.note);
    setText(elements.autoNote, displayCode === defaultLanguage ? 'browser language' : 'your choice');

    if (elements.buttonPreview.dataset.state !== view.preview) {
      elements.buttonPreview.dataset.state = view.preview;
    }
    if (elements.previewMark.dataset.icon !== view.preview) {
      elements.previewMark.dataset.icon = view.preview;
      elements.previewMark.innerHTML = MARK_ICONS[view.preview] || '';
    }

    renderTracks(view.tracks, view.emptyText);
  }

  async function refreshFromTab() {
    if (refreshInFlight) {
      refreshAgain = true;
      return;
    }
    refreshInFlight = true;
    try {
      let tabs = [];
      try {
        tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      } catch (_) {
        tabs = [];
      }
      const tab = tabs && tabs[0];
      if (!tab || tab.id == null) {
        activeTab = null;
        bridgeState = null;
        reachable = false;
        popupShowFlags = true;
        render();
        return;
      }

      activeTab = {
        id: tab.id,
        url: typeof tab.url === 'string' ? tab.url : '',
      };

      if (activeTab.url && !isSupportedYoutubeUrl(activeTab.url)) {
        bridgeState = null;
        reachable = false;
        popupShowFlags = true;
        render();
        return;
      }

      let response = null;
      let failed = false;
      try {
        response = await chrome.tabs.sendMessage(tab.id, { type: 'YAS_GET_STATE' });
      } catch (_) {
        failed = true;
      }

      if (failed || !response || !response.ok) {
        reachable = false;
        bridgeState = null;
        popupShowFlags = true;
        render();
        return;
      }

      reachable = true;
      const incoming = response.state || null;
      if (typeof response.showFlags === 'boolean') popupShowFlags = response.showFlags;
      else if (incoming && typeof incoming.showFlags === 'boolean') popupShowFlags = incoming.showFlags;

      if (pendingCode) {
        if (incoming && incoming.preferred === pendingCode) {
          pendingCode = null;
          bridgeState = incoming;
          selectedCode = incoming.preferred;
        }
        render();
        return;
      }

      bridgeState = incoming;
      if (bridgeState && bridgeState.preferred && bridgeState.preferred !== selectedCode) {
        selectedCode = bridgeState.preferred;
      }
      render();
    } catch (_) {
      reachable = false;
      bridgeState = null;
      render();
    } finally {
      refreshInFlight = false;
      if (refreshAgain) {
        refreshAgain = false;
        refreshFromTab();
      }
    }
  }

  async function onLanguageChange(nextCode) {
    if (pendingCode) return;
    const next = normalize(nextCode);
    if (!next) return;
    const previous = selectedCode;
    selectedCode = next;

    const tabUrl = activeTab && activeTab.url ? activeTab.url : '';
    const knownNonYoutube = Boolean(tabUrl) && !isSupportedYoutubeUrl(tabUrl);
    const canAwaitPage = reachable && (!tabUrl || isSupportedYoutubeUrl(tabUrl));

    if (knownNonYoutube || !canAwaitPage) {
      setSelectCode(next);
      render();
      try {
        await chrome.storage.local.set({ [STORAGE_KEY]: next });
      } catch (_) {
        selectedCode = previous;
        setSelectCode(previous);
        render();
      }
      return;
    }

    pendingCode = next;
    render();

    try {
      await chrome.storage.local.set({ [STORAGE_KEY]: next });
    } catch (_) {
      pendingCode = null;
      selectedCode = previous;
      setSelectCode(previous);
      render();
      return;
    }

    const started = Date.now();
    while (pendingCode && Date.now() - started < PENDING_TIMEOUT_MS) {
      await sleep(70);
      await refreshFromTab();
    }

    if (pendingCode) {
      pendingCode = null;
      if (bridgeState && bridgeState.preferred && bridgeState.preferred !== selectedCode) {
        selectedCode = bridgeState.preferred;
      } else if (!bridgeState) {
        selectedCode = previous;
      }
      setSelectCode(selectedCode);
      render();
    } else {
      render();
    }
  }

  function cleanup() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = 0;
    }
  }

  async function init() {
    for (const id of elementIds) elements[id] = document.getElementById(id);
    defaultLanguage = defaultFromBrowser();

    try {
      const stored = await chrome.storage.local.get(STORAGE_KEY);
      const raw = stored && stored[STORAGE_KEY];
      selectedCode = normalize(raw) || defaultLanguage;
    } catch (_) {
      selectedCode = defaultLanguage;
    }

    buildLanguageControls();
    render();

    window.addEventListener('pagehide', cleanup, { once: true });

    await refreshFromTab();
    pollTimer = setInterval(() => {
      if (!document.hidden) refreshFromTab();
    }, POLL_INTERVAL_MS);
  }

  init();
})();

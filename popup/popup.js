(function startPopup() {
  'use strict';

  const LANGS = globalThis.YASLanguages;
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
    'languageSelect',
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

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function setText(node, text) {
    if (node && node.textContent !== text) node.textContent = text;
  }

  function normalize(value) {
    return LANGS.normalizeCode(value);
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

  function ensureOption(code) {
    if (!code) return;
    const exists = Array.from(elements.languageSelect.options)
      .some((option) => option.value === code);
    if (exists) return;
    const option = document.createElement('option');
    option.value = code;
    option.textContent = LANGS.getLanguageInfo(code).name;
    otherGroup.appendChild(option);
  }

  function setSelectCode(code) {
    ensureOption(code);
    if (elements.languageSelect.value !== code) elements.languageSelect.value = code;
  }

  function buildLanguageControls() {
    const popularGroup = document.createElement('optgroup');
    popularGroup.label = 'Популярные';
    otherGroup = document.createElement('optgroup');
    otherGroup.label = 'Другие языки';

    for (const language of LANGS.LANGUAGES) {
      const option = document.createElement('option');
      option.value = language.code;
      option.textContent = language.name;
      (language.popular ? popularGroup : otherGroup).appendChild(option);
    }
    elements.languageSelect.appendChild(popularGroup);
    elements.languageSelect.appendChild(otherGroup);
    ensureOption(selectedCode);
    setSelectCode(selectedCode);
  }

  function previewLoadingView(code) {
    const meta = LANGS.getLanguageInfo(code);
    return {
      statusCard: 'loading',
      chip: 'поиск',
      code: meta.short,
      title: 'Проверяем дорожки…',
      text: `Ищем перевод на «${meta.name}» среди звуковых дорожек ролика.`,
      preview: 'loading',
      note: 'проверяем',
      tracks: [],
      emptyText: 'Ждём список дорожек от плеера…',
    };
  }

  function outsideView(code) {
    const meta = LANGS.getLanguageInfo(code);
    return {
      statusCard: 'idle',
      chip: 'ожидание',
      code: meta.short,
      title: 'Здесь нет ролика',
      text: 'Откройте видео на YouTube. Кнопка перевода появится прямо в плеере — слева от шестерёнки.',
      preview: 'idle',
      note: 'ждём ролик',
      tracks: [],
      emptyText: 'Здесь появятся звуковые дорожки, когда вы откроете видео на YouTube.',
    };
  }

  function refreshNeededView(code) {
    const meta = LANGS.getLanguageInfo(code);
    return {
      statusCard: 'error',
      chip: 'обновление',
      code: meta.short,
      title: 'Обновите вкладку',
      text: 'Расширение подключится к плееру после перезагрузки страницы YouTube. Язык уже сохранён — кнопка появится сразу.',
      preview: 'idle',
      note: 'после перезагрузки',
      tracks: [],
      emptyText: 'Перезагрузите страницу YouTube — и здесь появятся дорожки этого ролика.',
    };
  }

  function connectingView(code) {
    const meta = LANGS.getLanguageInfo(code);
    return {
      statusCard: 'loading',
      chip: 'поиск',
      code: meta.short,
      title: 'Подключаемся к плееру…',
      text: 'Ещё мгновение — и проверим, какие переводы доступны для этого ролика.',
      preview: 'loading',
      note: 'проверяем',
      tracks: [],
      emptyText: 'Ждём список дорожек от плеера…',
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
          chip: 'ожидание',
          code: short,
          title: 'Откройте обычный ролик',
          text: 'Shorts пока не поддерживаются. На странице обычного видео кнопка перевода появится в плеере — слева от шестерёнки.',
          preview: 'idle',
          note: 'ждём ролик',
          tracks: [],
          emptyText: 'Для Shorts кнопка пока не появляется. Откройте обычное видео на YouTube.',
        };
      }
      return {
        statusCard: 'idle',
        chip: 'ожидание',
        code: short,
        title: 'Откройте ролик',
        text: 'Запустите видео на YouTube — кнопка перевода появится в плеере, слева от шестерёнки.',
        preview: 'idle',
        note: 'ждём ролик',
        tracks: [],
        emptyText: 'Здесь появятся звуковые дорожки, когда вы откроете видео на YouTube.',
      };
    }

    if (status === 'loading') {
      return {
        statusCard: 'loading',
        chip: 'поиск',
        code: short,
        title: 'Проверяем дорожки…',
        text: `Ищем перевод на «${name}» среди звуковых дорожек ролика.`,
        preview: 'loading',
        note: 'проверяем',
        tracks,
        emptyText: 'Ждём список дорожек от плеера…',
      };
    }

    if (status === 'switching') {
      return {
        statusCard: 'loading',
        chip: 'настройка',
        code: short,
        title: 'Переключаем звук…',
        text: `Включаем дорожку на языке «${name}».`,
        preview: 'loading',
        note: 'секунду…',
        tracks,
        emptyText: 'Ждём список дорожек от плеера…',
      };
    }

    if (status === 'available') {
      return {
        statusCard: 'available',
        chip: 'доступен',
        code: short,
        title: 'Перевод доступен',
        text: `Нажмите кнопку в плеере — YouTube включит звук на языке «${name}».`,
        preview: 'available',
        note: 'один клик',
        tracks,
        emptyText: 'YouTube не вернул список звуковых дорожек.',
      };
    }

    if (status === 'active') {
      return {
        statusCard: 'active',
        chip: 'в эфире',
        code: short,
        title: 'Перевод включён',
        text: 'Сейчас звучит перевод. Повторный клик по кнопке в плеере вернёт оригинальную дорожку.',
        preview: 'active',
        note: 'звучит сейчас',
        tracks,
        emptyText: 'YouTube не вернул список звуковых дорожек.',
      };
    }

    if (status === 'unavailable' && state.reason === 'no-track') {
      return {
        statusCard: 'unavailable',
        chip: 'недоступно',
        code: short,
        title: 'Перевода нет',
        text: `В этом ролике нет звуковой дорожки на языке «${name}». Кнопка в плеере заблокирована.`,
        preview: 'unavailable',
        note: 'кнопка закрыта',
        tracks,
        emptyText: 'У этого ролика не нашлось звуковых дорожек.',
      };
    }

    return {
      statusCard: 'unavailable',
      chip: 'нет данных',
      code: short,
      title: 'Дорожки не прочитались',
      text: 'Плеер не отдал список звуковых дорожек. Попробуйте обновить страницу или перезапустить ролик.',
      preview: 'unavailable',
      note: 'кнопка закрыта',
      tracks,
      emptyText: 'Плеер не прислал список дорожек. Попробуйте обновить страницу.',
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

  function trackCodeLabel(track) {
    const raw = String(track.code || track.id || '').toLowerCase();
    const base = raw.split('-')[0].replace(/[^a-z0-9]/g, '');
    return (base || '??').slice(0, 3).toUpperCase();
  }

  function renderTracks(tracks, emptyText) {
    const key = JSON.stringify(tracks);
    if (key === lastTracksKey && emptyText === lastEmptyKey) return;
    lastTracksKey = key;
    lastEmptyKey = emptyText;

    const previousScroll = elements.trackList.scrollTop;
    const fragment = document.createDocumentFragment();
    for (const track of tracks) {
      const item = document.createElement('li');
      item.className = 'track';
      item.dataset.target = String(Boolean(track.target));
      item.dataset.active = String(Boolean(track.active));

      const code = document.createElement('span');
      code.className = 'track__code';
      code.setAttribute('aria-hidden', 'true');
      code.textContent = trackCodeLabel(track);

      const name = document.createElement('span');
      name.className = 'track__name';
      name.textContent = track.name || track.code || 'Звуковая дорожка';
      name.title = name.textContent;

      item.appendChild(code);
      item.appendChild(name);

      const badgeText = track.active ? 'сейчас' : (track.target ? 'цель' : '');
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
    if (elements.languageSelect.disabled !== selectDisabled) {
      elements.languageSelect.disabled = selectDisabled;
    }
    if (elements.languageSelect.value !== displayCode) setSelectCode(displayCode);

    elements.statusCard.dataset.status = view.statusCard;
    setText(elements.statusChip, view.chip);
    setText(elements.statusCode, view.code);
    setText(elements.selectedCode, view.code);
    setText(elements.previewCode, view.code);
    setText(elements.footerCode, view.code);
    setText(elements.statusTitle, view.title);
    setText(elements.statusText, view.text);
    setText(elements.statusFootnote, view.note);
    setText(elements.autoNote, displayCode === defaultLanguage ? 'язык браузера' : 'ваш выбор');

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
        render();
        return;
      }

      reachable = true;
      const incoming = response.state || null;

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

  async function onLanguageChange() {
    if (pendingCode) return;
    const next = normalize(elements.languageSelect.value);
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

    elements.languageSelect.addEventListener('change', onLanguageChange);
    window.addEventListener('pagehide', cleanup, { once: true });

    await refreshFromTab();
    pollTimer = setInterval(() => {
      if (!document.hidden) refreshFromTab();
    }, POLL_INTERVAL_MS);
  }

  init();
})();

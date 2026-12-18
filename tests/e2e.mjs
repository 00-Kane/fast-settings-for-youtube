#!/usr/bin/env node
/**
 * End-to-end проверка расширения в Chromium: загружаем unpacked-расширение,
 * подменяем https://www.youtube.com/* макетом плеера и проходим сценарии
 * пользователя. Макет повторяет публичные методы плеера YouTube
 * getAvailableAudioTracks / getAudioTrack / setAudioTrack.
 *
 * Драйвер: playwright-core (channel: chromium) или playwright. Путь к уже
 * установленному Chromium можно задать через YT_AUDIO_TEST_EXECUTABLE.
 * Проверка собранного dist: YT_AUDIO_TEST_EXTENSION=/путь/к/расширению.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.YT_AUDIO_TEST_EXTENSION
  ? path.resolve(process.env.YT_AUDIO_TEST_EXTENSION)
  : path.resolve(here, '..');
const artifactsDir = path.join(here, 'artifacts');
const LANGS = require(path.join(root, 'shared', 'languages.js'));

function resolveChromium() {
  const candidates = [
    process.env.YT_AUDIO_TEST_DRIVER,
    'playwright-core',
    'playwright',
  ].filter(Boolean);
  const errors = [];
  for (const candidate of candidates) {
    try {
      const mod = require(candidate);
      const chromium = mod.chromium || (mod.default && mod.default.chromium);
      if (chromium) return chromium;
    } catch (error) {
      errors.push(`${candidate}: ${error.message}`);
    }
  }
  throw new Error(
    'Не найден драйвер Chromium. Установите playwright-core или задайте YT_AUDIO_TEST_DRIVER.\n'
    + errors.join('\n')
  );
}

let passed = 0;
function ok(condition, message) {
  if (!condition) throw new Error(`ПРОВАЛ: ${message}`);
  passed += 1;
  console.log(`  ✓ ${message}`);
}
function eq(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`ПРОВАЛ: ${message}\n    ожидалось: ${JSON.stringify(expected)}\n    получено:  ${JSON.stringify(actual)}`);
  }
  passed += 1;
  console.log(`  ✓ ${message}`);
}
function includes(actual, expected, message) {
  if (typeof actual !== 'string' || !actual.includes(expected)) {
    throw new Error(`ПРОВАЛ: ${message}\n    ожидалась подстрока: ${JSON.stringify(expected)}\n    получено: ${JSON.stringify(actual)}`);
  }
  passed += 1;
  console.log(`  ✓ ${message}`);
}

const plainHtml = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>YouTube</title></head><body><h1>YouTube</h1><p>Макет главной страницы</p></body></html>';

function attachErrors(page, bucket) {
  page.on('console', (message) => {
    if (message.type() === 'error') bucket.push(`[console.error] ${message.text()}`);
  });
  page.on('pageerror', (error) => bucket.push(`[pageerror] ${error.message}`));
}

async function buttonInfo(page) {
  return page.evaluate(() => {
    const control = document.querySelector('#movie_player .yas-control');
    const btn = control ? control.querySelector('.yas-btn') : null;
    const arrow = control ? control.querySelector('.yas-arrow') : null;
    if (!control || !btn) return null;
    const style = getComputedStyle(btn);
    return {
      state: btn.dataset.yasState || '',
      controlState: control.dataset.yasState || '',
      disabled: btn.disabled,
      label: btn.getAttribute('aria-label') || '',
      title: btn.title || '',
      code: btn.querySelector('.yas-btn__code')?.textContent || '',
      bg: style.backgroundColor,
      color: style.color,
      arrowExists: Boolean(arrow),
      arrowExpanded: arrow ? arrow.getAttribute('aria-expanded') : null,
      arrowDisabled: arrow ? arrow.disabled : null,
      arrowLabel: arrow ? arrow.getAttribute('aria-label') || '' : '',
      arrowBg: arrow ? getComputedStyle(arrow).backgroundColor : '',
      connected: control.isConnected,
    };
  });
}

async function waitForButtonState(page, expected, timeout = 8000) {
  await page.waitForFunction((wanted) => {
    const el = document.querySelector('#movie_player .yas-btn');
    return Boolean(el && el.dataset.yasState === wanted);
  }, expected, { timeout });
  return buttonInfo(page);
}

async function panelInfo(page) {
  return page.evaluate(() => {
    const panel = document.querySelector('#movie_player .yas-panel');
    if (!panel) return null;
    const panelRect = panel.getBoundingClientRect();
    const controlRect = document.querySelector('#movie_player .yas-control').getBoundingClientRect();
    const gear = panel.querySelector('.yas-panel__gear');
    const selected = panel.querySelector('.yas-lang[aria-checked="true"]');
    const input = panel.querySelector('.yas-switch__input');
    const head = panel.querySelector('.yas-panel__head');
    return {
      view: panel.dataset.view || '',
      title: panel.querySelector('.yas-panel__title')?.textContent || '',
      eyebrow: panel.querySelector('.yas-panel__eyebrow')?.textContent || '',
      gearExists: Boolean(gear),
      gearExpanded: gear ? gear.getAttribute('aria-expanded') : null,
      gearInHead: Boolean(gear && head && head.contains(gear)),
      firstChildIsHead: panel.firstElementChild === head,
      selectedCode: selected ? selected.dataset.code : null,
      langCount: panel.querySelectorAll('.yas-lang').length,
      switchChecked: input ? input.checked : null,
      settingState: panel.querySelector('.yas-setting__state')?.textContent || '',
      note: panel.querySelector('.yas-panel__note')?.textContent || '',
      arrowExpanded: document.querySelector('#movie_player .yas-arrow')?.getAttribute('aria-expanded') || null,
      insidePlayer: panel.parentElement && panel.parentElement.id === 'movie_player',
      aboveControls: Math.round(panelRect.bottom) <= Math.round(controlRect.top) + 1,
      panelWidth: Math.round(panelRect.width),
    };
  });
}

async function openAccordion(page) {
  await page.locator('#movie_player .yas-arrow').click();
  await page.locator('#movie_player .yas-panel').waitFor({ state: 'visible', timeout: 3000 });
}

async function waitPanelClosed(page) {
  await page.locator('#movie_player .yas-panel').waitFor({ state: 'detached', timeout: 3000 });
}

async function getActiveId(page) {
  return page.evaluate(() => window.__mock.activeId);
}

async function getSetCalls(page) {
  return page.evaluate(() => window.__mock.setCalls);
}

async function getCounters(page) {
  return page.evaluate(() => ({
    player: window.__playerClicks || 0,
    controls: window.__controlClicks || 0,
  }));
}

async function getStorage(worker) {
  return worker.evaluate(async () => chrome.storage.local.get(['preferredLanguage', 'autoEnable']));
}

async function waitForStorage(worker, expected, timeout = 2500) {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    last = await getStorage(worker);
    const matches = Object.entries(expected).every(([key, value]) => last[key] === value);
    if (matches) return last;
    await delay(50);
  }
  throw new Error(`Хранилище не пришло к ${JSON.stringify(expected)}; получено ${JSON.stringify(last)}`);
}

async function openScenario(page, worker, videoId, { lang, auto }) {
  await worker.evaluate(async ({ language, autoEnable }) => {
    await chrome.storage.local.set({ preferredLanguage: language, autoEnable });
  }, { language: lang, autoEnable: auto });
  await page.goto('https://www.youtube.com/watch?v=' + encodeURIComponent(videoId), { waitUntil: 'load' });
  await page.waitForSelector('#movie_player .ytp-right-controls-left .yas-control .yas-btn', { timeout: 8000 });
}

async function openPopup(context, extensionId, targetTab, errorBucket) {
  const popup = await context.newPage();
  popup.on('console', (message) => {
    if (message.type() === 'error') errorBucket.push(`[popup console.error] ${message.text()}`);
  });
  popup.on('pageerror', (error) => errorBucket.push(`[popup pageerror] ${error.message}`));
  await popup.setViewportSize({ width: 380, height: 650 });
  await popup.addInitScript((tab) => {
    // В обычной вкладке popup считает активной саму себя. Для теста подменяем
    // только tabs.query, оставляя настоящий tabs.sendMessage к вкладке YouTube.
    const tabsApi = chrome.tabs;
    const originalQuery = tabsApi.query.bind(tabsApi);
    try {
      Object.defineProperty(tabsApi, 'query', {
        configurable: true,
        value: async (query) => {
          if (query && query.active && query.currentWindow) return [tab];
          return originalQuery(query);
        },
      });
    } catch (error) {
      window.__stubError = String(error);
    }
  }, targetTab);
  await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`, { waitUntil: 'load' });
  return popup;
}

async function popupInfo(popup) {
  return popup.evaluate(() => ({
    title: document.querySelector('#statusTitle')?.textContent || '',
    text: document.querySelector('#statusText')?.textContent || '',
    cardStatus: document.querySelector('#statusCard')?.dataset.status || '',
    chip: document.querySelector('#statusChip')?.textContent || '',
    code: document.querySelector('#statusCode')?.textContent || '',
    selected: document.querySelector('#languageSelect')?.value || '',
    preview: document.querySelector('#buttonPreview')?.dataset.state || '',
    count: document.querySelector('#trackCount')?.textContent || '',
    tracks: Array.from(document.querySelectorAll('.track')).map((li) => ({
      code: li.querySelector('.track__code')?.textContent || '',
      name: li.querySelector('.track__name')?.textContent || '',
      target: li.dataset.target === 'true',
      active: li.dataset.active === 'true',
      badge: li.querySelector('.track__badge')?.textContent || '',
    })),
    bodyWidth: Math.round(document.body.getBoundingClientRect().width),
    bodyHeight: Math.round(document.body.getBoundingClientRect().height),
    stubError: window.__stubError || null,
    footnote: document.querySelector('.footer p')?.textContent || '',
  }));
}

async function main() {
  fs.mkdirSync(artifactsDir, { recursive: true });
  const mockHtml = fs.readFileSync(path.join(here, 'fixtures', 'mock-youtube.html'), 'utf8');
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yas-e2e-'));
  const chromium = resolveChromium();
  let context = null;
  let page = null;
  let popup = null;
  const pageErrors = [];
  const newTabErrors = [];
  const popupErrors = [];
  const allErrors = [];

  try {
    console.log('Запуск Chromium с распакованным расширением…');
    const launchOptions = {
      headless: true,
      viewport: { width: 1280, height: 880 },
      locale: 'ru-RU',
      args: [
        `--disable-extensions-except=${root}`,
        `--load-extension=${root}`,
        '--no-first-run',
        '--disable-default-apps',
        '--lang=ru-RU',
      ],
    };
    if (process.env.YT_AUDIO_TEST_EXECUTABLE) {
      launchOptions.executablePath = process.env.YT_AUDIO_TEST_EXECUTABLE;
    } else {
      launchOptions.channel = 'chromium';
    }
    context = await chromium.launchPersistentContext(profileDir, launchOptions);

    await context.route('https://www.youtube.com/**', async (route) => {
      const url = new URL(route.request().url());
      const isWatch = url.pathname === '/watch' && url.searchParams.has('v');
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          // Как на настоящем YouTube: MAIN-мир страницы работает под Trusted Types.
          'content-security-policy': "require-trusted-types-for 'script'",
        },
        body: isWatch ? mockHtml : plainHtml,
      });
    });

    let worker = context.serviceWorkers()[0];
    if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 15000 });
    const extensionId = new URL(worker.url()).host;
    console.log(`  Расширение загружено: ${extensionId}`);

    page = context.pages()[0] || await context.newPage();
    attachErrors(page, pageErrors);
    await page.setViewportSize({ width: 1280, height: 880 });

    console.log('\n1. Расположение, белая кнопка в выключенном режиме и стрелка аккордеона');
    await openScenario(page, worker, 'initial', { lang: 'ru', auto: false });
    let info = await waitForButtonState(page, 'available');
    ok(info.connected, 'кнопка встроена в плеер');
    eq(info.code, 'RU', 'на кнопке — код выбранного языка RU');
    eq(info.disabled, false, 'перевод доступен — переключатель активен');
    eq(info.label, 'Включить перевод на «Русский»', 'подсказка объясняет, что делает клик');
    eq(info.bg, 'rgb(255, 255, 255)', 'в выключенном режиме кнопка белая');
    eq(info.color, 'rgb(15, 15, 15)', 'текст и значки на белой кнопке — тёмные');
    eq(info.arrowBg, 'rgb(255, 255, 255)', 'секция стрелки тоже белая');
    ok(info.arrowExists, 'рядом с кнопкой есть отдельная стрелка аккордеона');
    eq(info.arrowDisabled, false, 'стрелка аккордеона активна');
    eq(info.arrowExpanded, 'false', 'аккордеон изначально закрыт');
    const placement = await page.evaluate(() => {
      const player = document.querySelector('#movie_player');
      const control = player.querySelector('.ytp-right-controls-left .yas-control');
      const auto = player.querySelector('.ytp-autonav-toggle');
      const controlRect = control.getBoundingClientRect();
      const autoRect = auto.getBoundingClientRect();
      return {
        hostClass: control.parentElement.className,
        isFirstChild: control.parentElement.firstElementChild === control,
        beforeAutonav: Boolean(control.compareDocumentPosition(auto) & Node.DOCUMENT_POSITION_FOLLOWING),
        rightOfControl: Math.round(controlRect.right),
        leftOfAutonav: Math.round(autoRect.left),
        inLeftControls: Boolean(player.querySelector('.ytp-right-controls-left .yas-control')),
      };
    });
    ok(placement.inLeftControls, 'группа кнопок находится в левой секции правых контролов YouTube');
    ok(placement.isFirstChild, 'группа кнопок — самый первый элемент этой секции');
    ok(placement.beforeAutonav, 'в DOM кнопка стоит левее переключателя автовоспроизведения');
    ok(placement.rightOfControl <= placement.leftOfAutonav, 'визуально кнопка тоже левее автовоспроизведения');
    const initialMock = await page.evaluate(() => ({ activeId: window.__mock.activeId, calls: window.__mock.setCalls, playerClicks: window.__playerClicks }));
    eq(initialMock.activeId, 'en-US.4', 'без включённого автозапуска звучит оригинальная дорожка');
    eq(initialMock.calls.length, 0, 'до клика расширение не вызывало setAudioTrack');
    eq(initialMock.playerClicks, 0, 'клики по нашим элементам пока не доходили до плеера');
    await delay(200);
    await page.screenshot({ path: path.join(artifactsDir, 'player-available.png'), fullPage: true });

    console.log('\n2. Один клик включает перевод, повторный — возвращает оригинал');
    await page.locator('#movie_player .yas-btn').click();
    await waitForButtonState(page, 'active');
    await delay(260);
    info = await buttonInfo(page);
    eq(info.disabled, false, 'во включённом состоянии переключатель остаётся кликабельным');
    eq(info.label, 'Выключить перевод и вернуть оригинал', 'подсказка активной кнопки объясняет выключение');
    eq(await getActiveId(page), 'ru.3', 'плеер переключился на русскую дорожку');
    eq(JSON.stringify(await getSetCalls(page)), JSON.stringify(['ru.3']), 'setAudioTrack вызван один раз с русской дорожкой');
    eq(info.bg, 'rgb(255, 0, 51)', 'включённая кнопка окрашена в красный логотипа YouTube (#FF0033)');
    eq(info.color, 'rgb(255, 255, 255)', 'текст и значки на красной кнопке белые');
    eq(info.arrowBg, 'rgb(255, 0, 51)', 'секция стрелки в активном состоянии тоже красная');
    let storage = await waitForStorage(worker, { preferredLanguage: 'ru', autoEnable: true });
    eq(storage.autoEnable, true, 'включение кнопки запомнилось как автозапуск для новых видео');
    await page.waitForFunction(() => {
      const toast = document.querySelector('.yas-toast');
      return toast && toast.classList.contains('yas-toast--visible') && toast.textContent === 'Включён перевод: Русский';
    });
    ok(true, 'показано подтверждение «Включён перевод: Русский»');
    await delay(260);
    await page.screenshot({ path: path.join(artifactsDir, 'player-active.png'), fullPage: true });

    await page.locator('#movie_player .yas-btn').click();
    info = await waitForButtonState(page, 'available');
    await page.waitForFunction(() => {
      const toast = document.querySelector('.yas-toast');
      return toast && toast.classList.contains('yas-toast--visible') && toast.textContent === 'Включён оригинал: English (US) original';
    });
    ok(true, 'при выключении показано подтверждение «Включён оригинал: English (US) original»');
    eq(JSON.stringify(await getSetCalls(page)), JSON.stringify(['ru.3', 'en-US.4']), 'выключение вызвало setAudioTrack с id оригинальной дорожки');
    eq(await getActiveId(page), 'en-US.4', 'звук вернулся на оригинальную дорожку');
    eq(info.code, 'RU', 'кнопка осталась с кодом выбранного языка RU');
    eq(info.disabled, false, 'после выключения перевода кнопка снова активна и готова включить его');
    eq(info.label, 'Включить перевод на «Русский»', 'подсказка снова приглашает включить перевод');
    storage = await waitForStorage(worker, { preferredLanguage: 'ru', autoEnable: false });
    eq(storage.autoEnable, false, 'выключение кнопки отключило автозапуск для новых видео');
    await page.mouse.move(520, 70);
    await delay(280);
    info = await buttonInfo(page);
    eq(info.bg, 'rgb(255, 255, 255)', 'после выключения кнопка снова белая');
    eq(info.color, 'rgb(15, 15, 15)', 'текст на выключенной кнопке снова тёмный');
    eq((await getCounters(page)).player, 0, 'клики по основной кнопке не всплыли к плееру YouTube');

    console.log('\n3. Включение на одном видео продолжает работать на следующих роликах и новых вкладках');
    await page.locator('#movie_player .yas-btn').click();
    await waitForButtonState(page, 'active');
    await waitForStorage(worker, { autoEnable: true });
    await page.evaluate(() => window.__mock.navigate('clip-two', window.__mock.DEFAULT_TRACKS, 'en-US.4'));
    info = await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'ru.3');
    eq(info.code, 'RU', 'на следующем ролике кнопка сама стала русской и активной');
    eq(await getActiveId(page), 'ru.3', 'на следующем ролике перевод включился автоматически');
    eq(JSON.stringify(await getSetCalls(page)), JSON.stringify(['ru.3']), 'автопереключение вызвало setAudioTrack с русской дорожкой');
    eq(await page.evaluate(() => window.__mock.videoId), 'clip-two', 'SPA-переход действительно произошёл');

    const newTab = await context.newPage();
    attachErrors(newTab, newTabErrors);
    await newTab.setViewportSize({ width: 1280, height: 880 });
    await newTab.goto('https://www.youtube.com/watch?v=brand-new-tab', { waitUntil: 'load' });
    let newInfo = await waitForButtonState(newTab, 'active');
    await newTab.waitForFunction(() => window.__mock.activeId === 'ru.3');
    eq(newInfo.code, 'RU', 'в новой вкладке кнопка сразу активна и показывает RU');
    eq(await getActiveId(newTab), 'ru.3', 'в новой вкладке перевод включился сам, без клика');
    eq(JSON.stringify(await getSetCalls(newTab)), JSON.stringify(['ru.3']), 'новая вкладка вызвала setAudioTrack один раз с русской дорожкой');
    await newTab.close();

    await page.bringToFront();
    await page.evaluate(() => window.__mock.setActive('en-US.4'));
    await waitForButtonState(page, 'available');
    await delay(950);
    eq(await getActiveId(page), 'en-US.4', 'ручное выключение через меню YouTube не перебивается фоновым автозапуском');
    eq((await buttonInfo(page)).label, 'Включить перевод на «Русский»', 'кнопка после ручного возврата к оригиналу снова приглашает включить перевод');

    console.log('\n4. Аккордеон: язык выбирается в плеере; при автозапуске новый язык применяется сразу');
    await openScenario(page, worker, 'accordion-auto', { lang: 'ru', auto: true });
    info = await waitForButtonState(page, 'active');
    eq(await getActiveId(page), 'ru.3', 'на новом ролике с автозапуском сразу зазвучал русский перевод');
    await openAccordion(page);
    let panel = await panelInfo(page);
    ok(Boolean(panel), 'аккордеон открылся внутри плеера');
    eq(panel.view, 'languages', 'по умолчанию открыт список языков');
    eq(panel.title, 'Язык перевода', 'заголовок аккордеона — «Язык перевода»');
    ok(panel.firstChildIsHead, 'шапка аккордеона расположена сверху');
    ok(panel.gearExists, 'в шапке аккордеона есть шестерёнка настроек');
    ok(panel.gearInHead, 'шестерёнка находится именно в верхней шапке');
    eq(panel.gearExpanded, 'false', 'в виде списка языков шестерёнка свёрнута');
    eq(panel.selectedCode, 'ru', 'в списке отмечен текущий язык по умолчанию — русский');
    eq(panel.langCount, LANGS.LANGUAGES.length, 'в списке показаны все языки из справочника');
    eq(panel.arrowExpanded, 'true', 'стрелка сообщает, что аккордеон раскрыт');
    ok(panel.insidePlayer, 'аккордеон является частью плеера');
    ok(panel.aboveControls, 'аккордеон расположен над панелью управления и не перекрывает её');
    ok(panel.panelWidth <= 304 && panel.panelWidth >= 250, 'ширина аккордеона подходит для плеера');
    let counters = await getCounters(page);
    eq(counters.controls, 0, 'клик по стрелке не задел родные кнопки YouTube');
    await delay(260);
    await page.screenshot({ path: path.join(artifactsDir, 'panel-languages.png'), fullPage: true });

    await page.locator('#movie_player .yas-lang[data-code="de"]').click();
    await waitPanelClosed(page);
    info = await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'de.3');
    eq(info.code, 'DE', 'кнопка сразу переключилась на немецкий код DE');
    eq(await getActiveId(page), 'de.3', 'при включённом автозапуске выбор немецкого сразу включил немецкий перевод');
    eq(info.label, 'Выключить перевод и вернуть оригинал', 'подсказка активной кнопки осталась корректной');
    eq(info.arrowExpanded, 'false', 'после выбора языка аккордеон закрылся');
    storage = await waitForStorage(worker, { preferredLanguage: 'de', autoEnable: true });
    eq(storage.preferredLanguage, 'de', 'новый язык по умолчанию сохранён');
    eq(storage.autoEnable, true, 'автозапуск при выборе языка не сбросился');
    counters = await getCounters(page);
    eq(counters.player, 0, 'клики по элементам аккордеона не всплыли к плееру');
    eq(counters.controls, 0, 'клики по элементам аккордеона не задели родные контролы');

    const germanTab = await context.newPage();
    attachErrors(germanTab, newTabErrors);
    await germanTab.setViewportSize({ width: 1280, height: 880 });
    await germanTab.goto('https://www.youtube.com/watch?v=german-new-tab', { waitUntil: 'load' });
    newInfo = await waitForButtonState(germanTab, 'active');
    await germanTab.waitForFunction(() => window.__mock.activeId === 'de.3');
    eq(newInfo.code, 'DE', 'новая вкладка получила выбранный немецкий язык');
    eq(await getActiveId(germanTab), 'de.3', 'в новой вкладке автоматически включился немецкий перевод');
    await germanTab.close();
    await page.bringToFront();

    console.log('\n5. Аккордеон при выключенном автозапуске: язык меняется, звук не переключается; Escape закрывает');
    await openScenario(page, worker, 'accordion-off', { lang: 'ru', auto: false });
    await waitForButtonState(page, 'available');
    await openAccordion(page);
    panel = await panelInfo(page);
    eq(panel.selectedCode, 'ru', 'в списке по-прежнему отмечен русский');
    await page.locator('#movie_player .yas-lang[data-code="fr"]').click();
    await waitPanelClosed(page);
    info = await waitForButtonState(page, 'available');
    eq(info.code, 'FR', 'язык по умолчанию сменился на французский (FR)');
    eq(info.disabled, false, 'французский перевод доступен — кнопка активна');
    eq(await getActiveId(page), 'en-US.4', 'при выключенном автозапуске звук остался на оригинале');
    eq((await getSetCalls(page)).length, 0, 'при выключенном автозапуске setAudioTrack не вызывался');
    storage = await waitForStorage(worker, { preferredLanguage: 'fr', autoEnable: false });
    eq(storage.preferredLanguage, 'fr', 'французский язык сохранён как язык по умолчанию');
    eq(storage.autoEnable, false, 'автозапуск остался выключенным');
    await openAccordion(page);
    panel = await panelInfo(page);
    eq(panel.selectedCode, 'fr', 'при повторном открытии отмечен уже французский');
    await page.keyboard.press('Escape');
    await waitPanelClosed(page);
    eq((await buttonInfo(page)).arrowExpanded, 'false', 'Escape закрывает аккордеон');
    ok(true, 'после закрытия аккордеона кнопка осталась на месте');

    console.log('\n6. Шестерёнка вверху аккордеона: автозапуск по умолчанию включается и выключается');
    await openScenario(page, worker, 'gear-on', { lang: 'ru', auto: true });
    await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'ru.3');
    await openAccordion(page);
    await page.locator('#movie_player .yas-panel__gear').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel')?.dataset.view === 'settings');
    panel = await panelInfo(page);
    eq(panel.view, 'settings', 'шестерёнка открывает настройки');
    eq(panel.title, 'Настройки', 'заголовок настроек — «Настройки»');
    ok(panel.gearExists && panel.gearInHead, 'шестерёнка остаётся в верхней шапке и в настройках');
    eq(panel.gearExpanded, 'true', 'открытая шестерёнка подсвечена как активная');
    eq(panel.switchChecked, true, 'переключатель автозапуска показывает текущее состояние «включён»');
    includes(panel.settingState, 'включён', 'подпись состояния говорит, что автозапуск включён');
    includes(panel.note, 'новых вкладках', 'описание настройки объясняет её действие на новых вкладках');
    await delay(220);
    await page.screenshot({ path: path.join(artifactsDir, 'panel-settings.png'), fullPage: true });

    await page.locator('#movie_player .yas-panel .yas-switch').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel .yas-switch__input')?.checked === false);
    await waitForStorage(worker, { autoEnable: false });
    panel = await panelInfo(page);
    eq(panel.switchChecked, false, 'переключатель автозапуска выключился');
    includes(panel.settingState, 'выключен', 'подпись состояния говорит, что автозапуск выключен');
    eq(await getActiveId(page), 'ru.3', 'выключение настройки не обрывает перевод в текущем ролике');
    eq((await buttonInfo(page)).state, 'active', 'кнопка текущего ролика остаётся активной, пока пользователь сам её не выключит');
    await page.locator('#movie_player .yas-arrow').click();
    await waitPanelClosed(page);
    await page.evaluate(() => window.__mock.navigate('gear-off-next', window.__mock.DEFAULT_TRACKS, 'en-US.4'));
    await waitForButtonState(page, 'available');
    await delay(800);
    info = await buttonInfo(page);
    eq(await getActiveId(page), 'en-US.4', 'после выключения настройки следующий ролик начинается с оригинала');
    eq(JSON.stringify(await getSetCalls(page)), JSON.stringify([]), 'на следующем ролике автопереключение не вызывалось');
    eq(info.bg, 'rgb(255, 255, 255)', 'кнопка на следующем ролике белая — перевод выключен');

    await openAccordion(page);
    await page.locator('#movie_player .yas-panel__gear').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel')?.dataset.view === 'settings');
    eq((await panelInfo(page)).switchChecked, false, 'в настройках следующего ролика автозапуск всё ещё выключен');
    await page.locator('#movie_player .yas-panel .yas-switch').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel .yas-switch__input')?.checked === true);
    await waitForStorage(worker, { autoEnable: true });
    await delay(220);
    eq(await getActiveId(page), 'en-US.4', 'включение настройки на загруженном ролике не меняет звук текущего видео');
    eq((await buttonInfo(page)).state, 'available', 'текущая кнопка остаётся в состоянии «доступен» — настройка действует на новые вкладки');
    includes((await panelInfo(page)).settingState, 'включён', 'подпись состояния обновилась на «включён»');
    await page.locator('#movie_player .yas-arrow').click();
    await waitPanelClosed(page);
    await page.evaluate(() => window.__mock.navigate('gear-on-next', window.__mock.DEFAULT_TRACKS, 'en-US.4'));
    info = await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'ru.3');
    eq(info.code, 'RU', 'со включённой настройкой следующий ролик снова стартует с переводом');
    eq(JSON.stringify(await getSetCalls(page)), JSON.stringify(['ru.3']), 'на следующем ролике автоматически вызван setAudioTrack для русского перевода');
    await page.evaluate(() => window.__mock.navigate('gear-next-two', window.__mock.DEFAULT_TRACKS, 'en-US.4'));
    await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'ru.3');
    eq(JSON.stringify(await getSetCalls(page)), JSON.stringify(['ru.3']), 'автозапуск продолжает работать после перехода на ещё один ролик');

    console.log('\n7. Недоступный язык: переключатель заблокирован, стрелка активна и язык можно сменить');
    await openScenario(page, worker, 'unavailable-lang', { lang: 'uk', auto: false });
    info = await waitForButtonState(page, 'unavailable');
    eq(info.code, 'UK', 'на кнопке — код украинского UK');
    eq(info.disabled, true, 'переключатель disabled, потому что украинской дорожки нет');
    eq(info.label, 'Перевод на «Украинский» недоступен для этого видео', 'подсказка объясняет, почему переключатель заблокирован');
    eq(info.arrowDisabled, false, 'стрелка аккордеона остаётся активной даже при недоступном языке');
    eq(info.arrowExpanded, 'false', 'аккордеон при этом закрыт');
    eq(await page.evaluate(() => document.querySelector('#movie_player .yas-btn').matches(':disabled')), true, 'кнопка действительно является disabled-элементом');
    await delay(260);
    await page.screenshot({ path: path.join(artifactsDir, 'player-unavailable.png'), fullPage: true });
    await openAccordion(page);
    panel = await panelInfo(page);
    eq(panel.selectedCode, 'uk', 'в открытом списке отмечен украинский — его можно сменить');
    await page.locator('#movie_player .yas-lang[data-code="ru"]').click();
    await waitPanelClosed(page);
    info = await waitForButtonState(page, 'available');
    eq(info.code, 'RU', 'после выбора русского кнопка стала активной и показывает RU');
    eq(info.disabled, false, 'русский перевод доступен — переключатель разблокировался');
    eq(await getActiveId(page), 'en-US.4', 'звук остался на оригинале: автозапуск был выключен');
    eq((await getSetCalls(page)).length, 0, 'при смене языка с выключенным автозапуском setAudioTrack не вызывался');
    await waitForStorage(worker, { preferredLanguage: 'ru', autoEnable: false });

    console.log('\n8. Пока дорожки читаются, кнопка заблокирована, но аккордеон по-прежнему открывается');
    await openScenario(page, worker, 'loading-state', { lang: 'ru', auto: false });
    await waitForButtonState(page, 'available');
    await page.evaluate(() => window.__mock.setAvailableMode('loading'));
    info = await waitForButtonState(page, 'loading');
    eq(info.disabled, true, 'во время чтения дорожек кнопка disabled');
    eq(info.label, 'Проверяем доступные переводы…', 'подсказка сообщает о проверке');
    eq(info.arrowDisabled, false, 'стрелка аккордеона в это время активна');
    await openAccordion(page);
    eq((await panelInfo(page)).view, 'languages', 'аккордеон открывается и во время загрузки списка дорожек');
    await page.locator('#movie_player .yas-arrow').click();
    await waitPanelClosed(page);
    await page.evaluate(() => window.__mock.setAvailableMode('ok'));
    await waitForButtonState(page, 'available');
    ok(true, 'когда дорожки появились, кнопка вернулась в актуальное состояние');

    console.log('\n9. Ошибка переключения: сообщение, снятие блокировки и возврат в исходное состояние');
    await openScenario(page, worker, 'switch-error', { lang: 'ru', auto: false });
    await waitForButtonState(page, 'available');
    await page.evaluate(() => window.__mock.setSilentSwitch(true));
    await page.locator('#movie_player .yas-btn').click();
    info = await waitForButtonState(page, 'switching');
    eq(info.disabled, true, 'на время переключения переключатель disabled');
    eq(info.label, 'Переключаем звуковую дорожку…', 'подсказка сообщает о переключении');
    await waitForButtonState(page, 'available', 6500);
    await page.waitForFunction(() => {
      const toast = document.querySelector('.yas-toast');
      return toast && toast.classList.contains('yas-toast--visible') && toast.textContent === 'Не удалось переключить звуковую дорожку. Попробуйте ещё раз.';
    });
    ok(true, 'после таймаута показана ошибка, кнопка снова активна');
    eq(await getActiveId(page), 'en-US.4', 'при неудаче остаётся оригинальная дорожка');
    await page.evaluate(() => window.__mock.setSilentSwitch(false));

    console.log('\n10. Popup при включённом автозапуске: активное состояние, смена языка и недоступный язык');
    await openScenario(page, worker, 'popup-active', { lang: 'ru', auto: true });
    await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'ru.3');
    const targetTabs = await worker.evaluate(async () => {
      const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
      return tabs.map((tab) => ({ id: tab.id, url: tab.url, title: tab.title }));
    });
    eq(targetTabs.length, 1, 'в браузере открыта одна вкладка YouTube для теста popup');
    const targetTab = targetTabs[0];

    popup = await openPopup(context, extensionId, targetTab, popupErrors);
    await popup.waitForFunction(() => {
      const title = document.querySelector('#statusTitle');
      const code = document.querySelector('#statusCode');
      return title && title.textContent === 'Перевод включён' && code && code.textContent === 'RU';
    }, null, { timeout: 6000 });
    let view = await popupInfo(popup);
    eq(view.stubError, null, 'тестовый драйвер вкладки в popup установлен без ошибок');
    eq(view.title, 'Перевод включён', 'popup показывает активный русский перевод');
    eq(view.cardStatus, 'active', 'табло статуса в состоянии active');
    eq(view.chip, 'в эфире', 'чип статуса — «в эфире»');
    eq(view.code, 'RU', 'крупный код языка в табло — RU');
    eq(view.selected, 'ru', 'в селекте выбран русский');
    eq(view.preview, 'active', 'миниатюра кнопки в плеере — красная активная');
    eq(view.count, '08', 'счётчик показывает 8 дорожек');
    eq(view.tracks.length, 8, 'список содержит все 8 дорожек ролика');
    eq(view.tracks.find((track) => track.active)?.name, 'Русский', 'активная дорожка в списке — русская');
    eq(view.tracks.find((track) => track.active)?.badge, 'сейчас', 'у активной дорожки есть отметка «сейчас»');
    eq(view.tracks.find((track) => track.active)?.target, true, 'русская дорожка одновременно отмечена как цель');
    includes(view.text, 'вернёт оригинальную дорожку', 'popup объясняет, что повторный клик вернёт оригинал');
    eq(view.bodyWidth, 380, 'ширина popup — 380 px');
    ok(view.bodyHeight <= 600, `высота содержимого popup помещается в лимит Chrome (${view.bodyHeight}px ≤ 600px)`);
    await delay(340);
    await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-active.png') });

    await popup.selectOption('#languageSelect', 'de');
    await popup.waitForFunction(() => {
      const title = document.querySelector('#statusTitle');
      const code = document.querySelector('#statusCode');
      return title && title.textContent === 'Перевод включён' && code && code.textContent === 'DE';
    }, null, { timeout: 6000 });
    view = await popupInfo(popup);
    eq(view.cardStatus, 'active', 'после выбора немецкого при автозапуске табло остаётся активным');
    eq(view.code, 'DE', 'код языка в табло сменился на DE');
    eq(view.selected, 'de', 'селект показывает немецкий');
    eq(view.preview, 'active', 'миниатюра кнопки остаётся красной активной');
    eq(view.tracks.find((track) => track.name === 'Deutsch')?.active, true, 'немецкая дорожка стала играющей');
    eq(view.tracks.find((track) => track.name === 'Deutsch')?.target, true, 'немецкая дорожка отмечена и как цель');
    let pageInfo = await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'de.3');
    eq(pageInfo.code, 'DE', 'кнопка в плеере тоже перешла на немецкий');
    eq(await getActiveId(page), 'de.3', 'при автозапуске выбор языка в popup сразу переключил перевод');
    await waitForStorage(worker, { preferredLanguage: 'de', autoEnable: true });

    await popup.selectOption('#languageSelect', 'uk');
    await popup.waitForFunction(() => {
      const title = document.querySelector('#statusTitle');
      const code = document.querySelector('#statusCode');
      return title && title.textContent === 'Перевода нет' && code && code.textContent === 'UK';
    }, null, { timeout: 6000 });
    view = await popupInfo(popup);
    eq(view.cardStatus, 'unavailable', 'для языка без перевода табло показывает «недоступно»');
    eq(view.chip, 'недоступно', 'чип статуса — «недоступно»');
    eq(view.code, 'UK', 'код языка — UK');
    eq(view.text.includes('«Украинский»'), true, 'текст объяснения называет выбранный язык');
    eq(view.preview, 'unavailable', 'миниатюра кнопки показывает замок');
    eq(view.count, '08', 'список дорожек по-прежнему виден');
    pageInfo = await waitForButtonState(page, 'unavailable');
    eq(pageInfo.disabled, true, 'реальная кнопка в плеере заблокирована после выбора украинского');
    eq(pageInfo.code, 'UK', 'реальная кнопка показывает UK');
    eq(await getActiveId(page), 'de.3', 'недоступность украинского не выключила уже звучащий немецкий перевод');
    await delay(340);
    await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-unavailable.png') });

    await popup.selectOption('#languageSelect', 'ru');
    await popup.waitForFunction(() => {
      const title = document.querySelector('#statusTitle');
      const code = document.querySelector('#statusCode');
      return title && title.textContent === 'Перевод включён' && code && code.textContent === 'RU';
    }, null, { timeout: 6000 });
    view = await popupInfo(popup);
    eq(view.cardStatus, 'active', 'возврат к русскому снова показывает активный перевод');
    pageInfo = await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'ru.3');
    eq(pageInfo.code, 'RU', 'кнопка в плеере вернулась к RU');
    eq(await getActiveId(page), 'ru.3', 'русский перевод включился автоматически после возврата языка');
    await popup.close();
    popup = null;
    await page.bringToFront();

    console.log('\n11. Popup при выключенном автозапуске: доступный перевод и смена языка без переключения звука');
    await openScenario(page, worker, 'popup-available', { lang: 'ru', auto: false });
    await waitForButtonState(page, 'available');
    popup = await openPopup(context, extensionId, targetTab, popupErrors);
    await popup.waitForFunction(() => {
      const title = document.querySelector('#statusTitle');
      const code = document.querySelector('#statusCode');
      return title && title.textContent === 'Перевод доступен' && code && code.textContent === 'RU';
    }, null, { timeout: 6000 });
    view = await popupInfo(popup);
    eq(view.cardStatus, 'available', 'при выключенном переводе popup показывает состояние «доступен»');
    eq(view.chip, 'доступен', 'чип статуса — «доступен»');
    eq(view.code, 'RU', 'код языка — RU');
    eq(view.selected, 'ru', 'в селекте выбран русский');
    eq(view.preview, 'available', 'миниатюра кнопки — белая кнопка-приглашение');
    eq(view.tracks.find((track) => track.name === 'English (US) original')?.active, true, 'оригинальная дорожка помечена как играющая');
    eq(view.tracks.find((track) => track.name === 'Русский')?.target, true, 'русская дорожка отмечена как цель');
    eq(view.tracks.find((track) => track.name === 'Русский')?.active, false, 'русская дорожка пока не играет');
    ok(view.bodyHeight <= 600, `высота popup в состоянии «доступен» тоже помещается в лимит Chrome (${view.bodyHeight}px ≤ 600px)`);

    await popup.selectOption('#languageSelect', 'de');
    await popup.waitForFunction(() => {
      const code = document.querySelector('#statusCode');
      const preview = document.querySelector('#buttonPreview');
      return code && code.textContent === 'DE' && preview && preview.dataset.state === 'available';
    }, null, { timeout: 6000 });
    view = await popupInfo(popup);
    eq(view.title, 'Перевод доступен', 'при выключенном автозапуске выбор немецкого не включает перевод сам');
    eq(view.cardStatus, 'available', 'табло остаётся в состоянии «доступен»');
    eq(view.code, 'DE', 'код языка — DE');
    eq(view.selected, 'de', 'селект показывает немецкий');
    eq(view.preview, 'available', 'миниатюра кнопки остаётся белой');
    eq(view.tracks.find((track) => track.name === 'Deutsch')?.target, true, 'немецкая дорожка отмечена как цель');
    eq(view.tracks.find((track) => track.name === 'Deutsch')?.active, false, 'немецкая дорожка пока не играет');
    eq(view.tracks.find((track) => track.name === 'English (US) original')?.active, true, 'оригинал продолжает играть');
    await waitForStorage(worker, { preferredLanguage: 'de', autoEnable: false });
    await delay(340);
    await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-available.png') });
    pageInfo = await waitForButtonState(page, 'available');
    eq(pageInfo.code, 'DE', 'кнопка в плеере перешла на немецкий код');
    eq(await getActiveId(page), 'en-US.4', 'звук в плеере остался на оригинале');
    eq((await getSetCalls(page)).length, 0, 'при выключенном автозапуске смена языка в popup не вызывала setAudioTrack');

    await popup.selectOption('#languageSelect', 'uk');
    await popup.waitForFunction(() => document.querySelector('#statusTitle')?.textContent === 'Перевода нет', null, { timeout: 6000 });
    eq((await popupInfo(popup)).preview, 'unavailable', 'украинский без перевода показывает замок в popup');
    await popup.close();
    popup = null;
    ok(popupErrors.length === 0, `popup отработал без ошибок в консоли${popupErrors.length ? ': ' + popupErrors.join(' | ') : ''}`);
    await page.bringToFront();

    console.log('\n12. Вне страницы видео кнопка и аккордеон убираются, состояние становится idle');
    await page.evaluate(() => window.__mock.returnHome());
    await page.waitForFunction(() => !document.querySelector('#movie_player .yas-control'), null, { timeout: 5000 });
    ok(true, 'после ухода со страницы видео группа кнопок удалена из плеера');
    eq(await page.evaluate(() => Boolean(document.querySelector('#movie_player .yas-panel'))), false, 'аккордеон вне страницы видео отсутствует');
    const idleReply = await worker.evaluate(async (tabId) => {
      return chrome.tabs.sendMessage(tabId, { type: 'YAS_GET_STATE' });
    }, targetTab.id);
    eq(idleReply.state.status, 'idle', 'состояние страницы стало idle');
    eq(idleReply.state.reason, 'not-watch', 'причина — это не страница просмотра');
    eq(idleReply.state.videoId, '', 'старый videoId не остался в состоянии');

    popup = await openPopup(context, extensionId, targetTab, popupErrors);
    await popup.waitForFunction(() => document.querySelector('#statusTitle')?.textContent === 'Откройте ролик', null, { timeout: 6000 });
    const idleView = await popupInfo(popup);
    eq(idleView.cardStatus, 'idle', 'popup вне страницы видео показывает состояние ожидания');
    includes(idleView.text, 'автовоспроизведения', 'подсказка вне видео называет новое место кнопки');
    ok(idleView.bodyHeight <= 600, `высота popup в состоянии ожидания помещается в лимит Chrome (${idleView.bodyHeight}px ≤ 600px)`);
    await popup.close();
    popup = null;
    ok(popupErrors.length === 0, `popup во всех состояниях отработал без ошибок в консоли${popupErrors.length ? ': ' + popupErrors.join(' | ') : ''}`);
    ok(pageErrors.length === 0, `основная вкладка YouTube-макета отработала без ошибок в консоли${pageErrors.length ? ': ' + pageErrors.join(' | ') : ''}`);
    ok(newTabErrors.length === 0, `новые вкладки YouTube-макета отработали без ошибок в консоли${newTabErrors.length ? ': ' + newTabErrors.join(' | ') : ''}`);
    console.log(`\nГОТОВО: ${passed} проверок пройдено.`);
  } catch (error) {
    console.error(`\n${error.stack || error.message}`);
    if (pageErrors.length) console.error('Ошибки основной вкладки:', pageErrors.join('\n'));
    if (newTabErrors.length) console.error('Ошибки новых вкладок:', newTabErrors.join('\n'));
    if (popupErrors.length) console.error('Ошибки popup:', popupErrors.join('\n'));
    if (page && !page.isClosed()) {
      try {
        await page.screenshot({ path: path.join(artifactsDir, 'failure-page.png'), fullPage: true });
      } catch (_) {}
    }
    if (popup && !popup.isClosed()) {
      try {
        await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'failure-popup.png') });
      } catch (_) {}
    }
    allErrors.push(error.message);
    process.exitCode = 1;
  } finally {
    if (popup && !popup.isClosed()) await popup.close().catch(() => {});
    if (context) await context.close().catch(() => {});
    try {
      fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (_) {}
  }
  if (allErrors.length) process.exitCode = 1;
}

main();

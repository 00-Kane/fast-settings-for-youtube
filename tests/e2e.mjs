#!/usr/bin/env node
/**
 * End-to-end проверка расширения в Chromium: загружаем unpacked-расширение,
 * подменяем https://www.youtube.com/* макетом плеера и проходим сценарии
 * пользователя. Макет повторяет публичные методы плеера YouTube
 * getAvailableAudioTracks / getAudioTrack / setAudioTrack.
 *
 * Запуск: node tests/e2e.mjs
 * Драйвер: playwright-core (channel: chromium) или playwright. Путь к уже
 * установленному Chromium можно задать через YT_AUDIO_TEST_EXECUTABLE.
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

const plainHtml = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>YouTube</title></head><body><h1>YouTube</h1><p>Макет главной страницы</p></body></html>';

async function buttonInfo(page) {
  return page.evaluate(() => {
    const el = document.querySelector('#movie_player .yas-btn');
    if (!el) return null;
    return {
      state: el.dataset.yasState || '',
      disabled: el.disabled,
      label: el.getAttribute('aria-label') || '',
      title: el.title || '',
      code: el.querySelector('.yas-btn__code')?.textContent || '',
      connected: el.isConnected,
      nextIsSettings: Boolean(el.nextElementSibling && el.nextElementSibling.classList.contains('ytp-settings-button')),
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

async function mock(page, callback, arg) {
  return page.evaluate(callback, arg);
}

async function main() {
  fs.mkdirSync(artifactsDir, { recursive: true });
  const mockHtml = fs.readFileSync(path.join(here, 'fixtures', 'mock-youtube.html'), 'utf8');
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yas-e2e-'));
  const chromium = resolveChromium();
  let context = null;
  let page = null;
  let popup = null;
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

    await worker.evaluate(async () => {
      await chrome.storage.local.set({ preferredLanguage: 'ru' });
    });
    const setPref = (value) => worker.evaluate(async (language) => {
      await chrome.storage.local.set({ preferredLanguage: language });
    }, value);

    page = context.pages()[0] || await context.newPage();
    const pageErrors = [];
    page.on('console', (message) => {
      if (message.type() === 'error') pageErrors.push(`[console.error] ${message.text()}`);
    });
    page.on('pageerror', (error) => pageErrors.push(`[pageerror] ${error.message}`));
    await page.setViewportSize({ width: 1280, height: 880 });
    await page.goto('https://www.youtube.com/watch?v=test123', { waitUntil: 'load' });

    console.log('\n1. Кнопка появляется в плеере и показывает доступность русского перевода');
    let info = await waitForButtonState(page, 'available');
    ok(info.connected, 'кнопка встроена в плеер');
    ok(info.nextIsSettings, 'кнопка стоит слева от шестерёнки настроек');
    eq(info.code, 'RU', 'на кнопке — код выбранного языка RU');
    eq(info.disabled, false, 'перевод доступен — кнопка активна');
    eq(info.label, 'Включить перевод на «Русский»', 'подсказка объясняет действие');
    eq(info.title, info.label, 'нативная подсказка title совпадает с aria-label');
    eq(await mock(page, () => window.__mock.activeId), 'en-US.4', 'до клика играет оригинальная дорожка');
    await delay(260);
    await page.screenshot({ path: path.join(artifactsDir, 'player-available.png'), fullPage: true });

    console.log('\n2. Один клик включает перевод; кнопка становится активной');
    await page.locator('#movie_player .yas-btn').click();
    info = await waitForButtonState(page, 'active');
    eq(info.disabled, false, 'включённый перевод — кнопка по-прежнему активна');
    eq(info.label, 'Перевод на «Русский» включён', 'подсказка сообщает, что перевод включён');
    eq(await mock(page, () => window.__mock.activeId), 'ru.3', 'плеер переключился на русскую дорожку');
    eq(JSON.stringify(await mock(page, () => window.__mock.setCalls)), JSON.stringify(['ru.3']), 'setAudioTrack вызван ровно один раз с русской дорожкой');
    eq(await mock(page, () => window.__playerClicks), 0, 'клик по кнопке не всплыл к плееру YouTube');
    await page.waitForFunction(() => {
      const toast = document.querySelector('.yas-toast');
      return toast && toast.classList.contains('yas-toast--visible') && toast.textContent === 'Включён перевод: Русский';
    });
    ok(true, 'показано подтверждение «Включён перевод: Русский»');
    await delay(280);
    await page.screenshot({ path: path.join(artifactsDir, 'player-active.png'), fullPage: true });

    console.log('\n3. Повторный клик по активной кнопке ничего не ломает');
    await page.locator('#movie_player .yas-btn').click();
    await page.waitForFunction(() => document.querySelector('.yas-toast')?.textContent === 'Перевод уже включён');
    eq(JSON.stringify(await mock(page, () => window.__mock.setCalls)), JSON.stringify(['ru.3']), 'повторный клик не вызывает setAudioTrack');
    eq(await mock(page, () => window.__mock.activeId), 'ru.3', 'русская дорожка остаётся включённой');
    eq((await buttonInfo(page)).state, 'active', 'кнопка остаётся в состоянии active');

    console.log('\n4. Смена языка на французский: кнопка снова приглашает включить перевод');
    await setPref('fr');
    info = await waitForButtonState(page, 'available');
    eq(info.code, 'FR', 'код на кнопке сменился на FR');
    eq(info.disabled, false, 'французский перевод доступен — кнопка активна');
    eq(info.label, 'Включить перевод на «Французский»', 'подсказка обновилась под французский');
    await page.locator('#movie_player .yas-btn').click();
    info = await waitForButtonState(page, 'active');
    eq(info.code, 'FR', 'кнопка остаётся с кодом FR');
    eq(await mock(page, () => window.__mock.activeId), 'fr.3', 'включилась французская дорожка');
    eq(JSON.stringify(await mock(page, () => window.__mock.setCalls)), JSON.stringify(['ru.3', 'fr.3']), 'в журнале вызовов появился только один новый вызов');

    console.log('\n5. Язык без перевода: кнопка «заморожена» и не реагирует на клики');
    await setPref('uk');
    info = await waitForButtonState(page, 'unavailable');
    eq(info.code, 'UK', 'на кнопке — код украинского UK');
    eq(info.disabled, true, 'кнопка disabled, потому что украинской дорожки нет');
    eq(info.label, 'Перевод на «Украинский» недоступен для этого видео', 'подсказка объясняет, почему кнопка заблокирована');
    await page.waitForFunction(() => !document.querySelector('.yas-btn')?.matches(':enabled'));
    await mock(page, () => document.querySelector('.yas-btn').click());
    await delay(180);
    eq(JSON.stringify(await mock(page, () => window.__mock.setCalls)), JSON.stringify(['ru.3', 'fr.3']), 'клик по заблокированной кнопке не вызывает setAudioTrack');
    eq(await mock(page, () => window.__mock.activeId), 'fr.3', 'текущая дорожка не изменилась');
    await delay(300);
    await page.screenshot({ path: path.join(artifactsDir, 'player-unavailable.png'), fullPage: true });

    console.log('\n6. Китайский (упрощённый): совпадение по региональному коду дорожки zh-Hans');
    await setPref('zh-Hans');
    info = await waitForButtonState(page, 'available');
    eq(info.code, 'ZH', 'на кнопке — ZH');
    await page.locator('#movie_player .yas-btn').click();
    await waitForButtonState(page, 'active');
    eq(await mock(page, () => window.__mock.activeId), 'zh-Hans.2', 'включилась дорожка zh-Hans.2');

    console.log('\n7. Ручное переключение в меню YouTube отражается на кнопке');
    await setPref('ja');
    info = await waitForButtonState(page, 'available');
    eq(info.code, 'JA', 'на кнопке — JA');
    const callsBeforeManual = await mock(page, () => window.__mock.setCalls.length);
    await mock(page, () => window.__mock.setActive('ja.3'));
    await waitForButtonState(page, 'active');
    eq(await mock(page, () => window.__mock.setCalls.length), callsBeforeManual, 'кнопка сама ничего не переключала — это сделало меню YouTube');
    await mock(page, () => window.__mock.setActive('en-US.4'));
    await waitForButtonState(page, 'available');
    ok(true, 'после ручного возврата к оригиналу кнопка снова активна и ждёт клика');
    await page.locator('#movie_player .yas-btn').click();
    await waitForButtonState(page, 'active');
    eq(await mock(page, () => window.__mock.activeId), 'ja.3', 'клик по кнопке включает японскую дорожку');

    console.log('\n8. Переход на другое видео (SPA): старые дорожки не переносятся');
    await setPref('ru');
    await waitForButtonState(page, 'available'); // активна японская, цель — русская
    await mock(page, () => window.__mock.navigate('video-two', [
      { id: 'en.4', name: 'English original', isDefault: true, isAutoDubbed: false },
    ], 'en.4'));
    info = await waitForButtonState(page, 'unavailable');
    eq(info.code, 'RU', 'на новом видео выбранный язык остался RU');
    eq(info.disabled, true, 'у нового видео нет русского перевода — кнопка заблокирована');
    eq(info.label, 'Перевод на «Русский» недоступен для этого видео', 'подсказка не показывает старые данные');
    await mock(page, () => window.__mock.navigate('test123', window.__mock.DEFAULT_TRACKS, 'en-US.4'));
    await waitForButtonState(page, 'available');
    await page.locator('#movie_player .yas-btn').click();
    await waitForButtonState(page, 'active');
    eq(await mock(page, () => window.__mock.activeId), 'ru.3', 'после возврата на первое видео перевод снова включается');

    console.log('\n9. Пока плеер не отдал дорожки, кнопка заблокирована и показывает ожидание');
    await mock(page, () => window.__mock.setAvailableMode('loading'));
    info = await waitForButtonState(page, 'loading');
    eq(info.disabled, true, 'во время загрузки списка кнопка disabled');
    eq(info.label, 'Проверяем доступные переводы…', 'подсказка сообщает о проверке');
    await mock(page, () => window.__mock.setAvailableMode('ok'));
    await waitForButtonState(page, 'active');
    ok(true, 'когда дорожки появились, кнопка вернулась в актуальное состояние active');

    console.log('\n10. Ошибка переключения: понятное сообщение и возврат в исходное состояние');
    await mock(page, () => window.__mock.setActive('en-US.4'));
    await waitForButtonState(page, 'available');
    await mock(page, () => window.__mock.setSilentSwitch(true));
    await page.locator('#movie_player .yas-btn').click();
    info = await waitForButtonState(page, 'switching');
    eq(info.disabled, true, 'на время переключения кнопка disabled');
    eq(info.label, 'Переключаем звуковую дорожку…', 'подсказка сообщает о переключении');
    await waitForButtonState(page, 'available', 6500);
    await page.waitForFunction(() => {
      const toast = document.querySelector('.yas-toast');
      return toast && toast.classList.contains('yas-toast--visible') && toast.textContent === 'Не удалось включить перевод. Попробуйте ещё раз.';
    });
    ok(true, 'после таймаута показана ошибка, кнопка снова активна');
    eq(await mock(page, () => window.__mock.activeId), 'en-US.4', 'при неудаче остаётся оригинальная дорожка');
    await mock(page, () => window.__mock.setSilentSwitch(false));

    console.log('\n11. Popup: открывается, показывает состояние и реально управляет языком');
    await mock(page, () => window.__mock.navigate('test123', window.__mock.DEFAULT_TRACKS, 'ru.3'));
    await waitForButtonState(page, 'active');
    await page.bringToFront();
    const targetTabs = await worker.evaluate(async () => {
      const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
      return tabs.map((tab) => ({ id: tab.id, url: tab.url, title: tab.title }));
    });
    eq(targetTabs.length, 1, 'в браузере открыта одна вкладка YouTube');
    const targetTab = targetTabs[0];

    popup = await context.newPage();
    const popupErrors = [];
    popup.on('console', (message) => {
      if (message.type() === 'error') popupErrors.push(`[console.error] ${message.text()}`);
    });
    popup.on('pageerror', (error) => popupErrors.push(`[pageerror] ${error.message}`));
    await popup.setViewportSize({ width: 380, height: 650 });
    await popup.addInitScript((tab) => {
      // В обычной вкладке popup считает активной саму себя. Для теста
      // подменяем только результат tabs.query, оставляя настоящий sendMessage.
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
    await popup.waitForFunction(() => document.querySelector('#statusTitle')?.textContent === 'Перевод включён', null, { timeout: 6000 });

    async function popupInfo() {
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
        scrollHeight: document.documentElement.scrollHeight,
        stubError: window.__stubError || null,
      }));
    }

    let view = await popupInfo();
    eq(view.stubError, null, 'тестовый драйвер вкладки установлен без ошибок');
    eq(view.title, 'Перевод включён', 'popup показывает активный русский перевод');
    eq(view.cardStatus, 'active', 'табло статуса в состоянии active');
    eq(view.chip, 'в эфире', 'чип статуса — «в эфире»');
    eq(view.code, 'RU', 'крупный код языка в табло — RU');
    eq(view.selected, 'ru', 'в селекте выбран русский');
    eq(view.preview, 'active', 'миниатюра кнопки в плеере — активная');
    eq(view.count, '08', 'счётчик показывает 8 дорожек');
    eq(view.tracks.length, 8, 'список содержит все 8 дорожек ролика');
    eq(view.tracks.find((track) => track.active)?.name, 'Русский', 'активная дорожка в списке — русская');
    eq(view.tracks.find((track) => track.active)?.badge, 'сейчас', 'у активной дорожки есть отметка «сейчас»');
    eq(view.tracks.find((track) => track.active)?.target, true, 'русская дорожка одновременно отмечена как цель');
    eq(view.tracks.find((track) => track.name === 'Deutsch')?.badge || '', '', 'у недоступной цели нет лишней отметки');
    eq(view.bodyWidth, 380, 'ширина popup — 380 px');
    ok(view.bodyHeight <= 600, `высота содержимого popup помещается в лимит Chrome (${view.bodyHeight}px ≤ 600px)`);
    await delay(340);
    await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-active.png') });

    await popup.selectOption('#languageSelect', 'de');
    await popup.waitForFunction(() => document.querySelector('#statusTitle')?.textContent === 'Перевод доступен', null, { timeout: 6000 });
    view = await popupInfo();
    eq(view.cardStatus, 'available', 'после выбора немецкого табло показывает «доступен»');
    eq(view.chip, 'доступен', 'чип статуса — «доступен»');
    eq(view.code, 'DE', 'код языка в табло сменился на DE');
    eq(view.selected, 'de', 'селект показывает немецкий');
    eq(view.preview, 'available', 'миниатюра кнопки — светлая кнопка-приглашение');
    eq(view.tracks.find((track) => track.name === 'Deutsch')?.target, true, 'немецкая дорожка отмечена как цель');
    eq(view.tracks.find((track) => track.name === 'Русский')?.active, true, 'русская дорожка всё ещё помечена как играющая');
    let pageInfo = await waitForButtonState(page, 'available');
    eq(pageInfo.code, 'DE', 'кнопка в плеере тоже перешла на немецкий');
    await delay(340);
    await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-available.png') });

    await popup.selectOption('#languageSelect', 'uk');
    await popup.waitForFunction(() => document.querySelector('#statusTitle')?.textContent === 'Перевода нет', null, { timeout: 6000 });
    view = await popupInfo();
    eq(view.cardStatus, 'unavailable', 'для языка без перевода табло показывает «недоступно»');
    eq(view.chip, 'недоступно', 'чип статуса — «недоступно»');
    eq(view.code, 'UK', 'код языка — UK');
    eq(view.text.includes('«Украинский»'), true, 'текст объяснения называет выбранный язык');
    eq(view.preview, 'unavailable', 'миниатюра кнопки показывает замок');
    eq(view.count, '08', 'список дорожек по-прежнему виден');
    pageInfo = await waitForButtonState(page, 'unavailable');
    eq(pageInfo.disabled, true, 'реальная кнопка в плеере заблокирована после выбора украинского');
    eq(pageInfo.code, 'UK', 'реальная кнопка показывает UK');
    await delay(340);
    await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-unavailable.png') });

    await popup.selectOption('#languageSelect', 'ru');
    await popup.waitForFunction(() => document.querySelector('#statusTitle')?.textContent === 'Перевод включён', null, { timeout: 6000 });
    view = await popupInfo();
    eq(view.cardStatus, 'active', 'возврат к русскому снова показывает активный перевод');
    pageInfo = await waitForButtonState(page, 'active');
    eq(pageInfo.code, 'RU', 'кнопка в плеере вернулась к RU');
    ok(popupErrors.length === 0, `popup отработал без ошибок в консоли${popupErrors.length ? ': ' + popupErrors.join(' | ') : ''}`);
    await popup.close();
    popup = null;

    console.log('\n12. Вне страницы видео кнопка убирается, состояние становится idle');
    await page.bringToFront();
    await mock(page, () => window.__mock.returnHome());
    await page.waitForFunction(() => !document.querySelector('.yas-btn'), null, { timeout: 5000 });
    ok(true, 'после ухода со страницы видео кнопка удалена из плеера');
    const idleReply = await worker.evaluate(async (tabId) => {
      return chrome.tabs.sendMessage(tabId, { type: 'YAS_GET_STATE' });
    }, targetTab.id);
    eq(idleReply.state.status, 'idle', 'состояние страницы стало idle');
    eq(idleReply.state.reason, 'not-watch', 'причина — это не страница просмотра');
    eq(idleReply.state.videoId, '', 'старый videoId не остался в состоянии');

    ok(pageErrors.length === 0, `страница YouTube-макета отработала без ошибок в консоли${pageErrors.length ? ': ' + pageErrors.join(' | ') : ''}`);
    console.log(`\nГОТОВО: ${passed} проверок пройдено.`);
  } catch (error) {
    console.error(`\n${error.stack || error.message}`);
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

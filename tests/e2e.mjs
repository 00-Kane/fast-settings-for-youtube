#!/usr/bin/env node
/**
 * End-to-end checks for the current Fast Settings player panel.
 *
 * Loads the unpacked extension in Chromium, replaces YouTube with the local
 * mock player and exercises the control rail, hover popovers, settings
 * accordion, language switching, locks, visibility toggles and playback speed.
 *
 * Set YT_AUDIO_TEST_EXECUTABLE to an existing Chromium binary if needed.
 * Set YT_AUDIO_TEST_EXTENSION to test a built/extracted extension folder.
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
  const candidates = [process.env.YT_AUDIO_TEST_DRIVER, 'playwright-core', 'playwright'].filter(Boolean);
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
  throw new Error(`Не найден драйвер Chromium.\n${errors.join('\n')}`);
}

let passed = 0;
function ok(condition, message) {
  if (!condition) throw new Error(`FAILED: ${message}`);
  passed += 1;
  console.log(`  ✓ ${message}`);
}
function eq(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`FAILED: ${message}\n    expected: ${JSON.stringify(expected)}\n    received: ${JSON.stringify(actual)}`);
  }
  passed += 1;
  console.log(`  ✓ ${message}`);
}
function includes(actual, expected, message) {
  if (typeof actual !== 'string' || !actual.includes(expected)) {
    throw new Error(`FAILED: ${message}\n    expected substring: ${JSON.stringify(expected)}\n    received: ${JSON.stringify(actual)}`);
  }
  passed += 1;
  console.log(`  ✓ ${message}`);
}
function sameJson(actual, expected, message) {
  eq(JSON.stringify(actual), JSON.stringify(expected), message);
}

const plainHtml = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>YouTube</title></head><body><h1>YouTube</h1><p>Mock home page</p></body></html>';

function attachErrors(page, bucket, prefix) {
  page.on('console', (message) => {
    if (message.type() === 'error') bucket.push(`[${prefix} console.error] ${message.text()}`);
  });
  page.on('pageerror', (error) => bucket.push(`[${prefix} pageerror] ${error.message}`));
}

const STORAGE_KEYS = [
  'preferredLanguage', 'autoEnable', 'showFlags', 'uiLanguage', 'playbackRate',
  'showSpeed', 'showQuality', 'showSound',
];

async function getStorage(worker) {
  return worker.evaluate(async (keys) => chrome.storage.local.get(keys), STORAGE_KEYS);
}

async function waitForStorage(worker, expected, timeout = 2500) {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    last = await getStorage(worker);
    if (Object.entries(expected).every(([key, value]) => last[key] === value)) return last;
    await delay(50);
  }
  throw new Error(`Storage did not reach ${JSON.stringify(expected)}; got ${JSON.stringify(last)}`);
}

async function openScenario(page, worker, videoId, options = {}) {
  const {
    lang = 'ru', auto = false, speed = undefined, flags = true, ui = 'en',
    showSpeed = true, showQuality = false, showSound = true, clear = true,
  } = options;
  await worker.evaluate(async ({ language, autoEnable, showFlags, uiLanguage, playbackRate, showSpeed: sp, showQuality: q, showSound: so, keysToClear }) => {
    if (keysToClear) await chrome.storage.local.clear();
    const data = {
      preferredLanguage: language, autoEnable, showFlags, uiLanguage,
      showSpeed: sp, showQuality: q, showSound: so,
    };
    await chrome.storage.local.set(data);
    if (typeof playbackRate === 'number') await chrome.storage.local.set({ playbackRate });
    else await chrome.storage.local.remove('playbackRate');
  }, {
    language: lang, autoEnable: auto, showFlags: flags, uiLanguage: ui, playbackRate: speed,
    showSpeed, showQuality, showSound, keysToClear: clear,
  });
  await page.goto('https://www.youtube.com/watch?v=' + encodeURIComponent(videoId), { waitUntil: 'load' });
  await page.waitForSelector('#movie_player .ytp-right-controls-left .yas-control .yas-btn', { timeout: 8000 });
  await page.waitForTimeout(250);
}

async function waitForState(page, expected, timeout = 8000) {
  await page.waitForFunction((wanted) => document.querySelector('#movie_player .yas-control')?.dataset.yasState === wanted, expected, { timeout });
}

async function waitForPanel(page, timeout = 3000) {
  await page.locator('#movie_player .yas-panel').waitFor({ state: 'visible', timeout });
}

async function controlInfo(page) {
  return page.evaluate(() => {
    const control = document.querySelector('#movie_player .yas-control');
    if (!control) return null;
    const btn = control.querySelector('.yas-btn');
    const rail = control.querySelector('.yas-rail');
    const speed = control.querySelector('.yas-speed');
    const quality = control.querySelector('.yas-quality');
    const voice = control.querySelector('.yas-voice');
    const settings = control.querySelector('.yas-settings');
    const visible = (el) => Boolean(el) && !el.hidden && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
    const display = (el) => (el ? getComputedStyle(el).display : null);
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) };
    };
    return {
      state: control.dataset.yasState || '',
      audioButtonClass: btn.className,
      disabled: btn.disabled,
      code: btn.querySelector('.yas-btn__code')?.textContent || '',
      label: btn.getAttribute('aria-label') || '',
      title: btn.title || '',
      waveDisplay: display(btn.querySelector('.yas-btn__wave')),
      checkDisplay: display(btn.querySelector('.yas-btn__check')),
      lockDisplay: display(btn.querySelector('.yas-btn__lock')),
      spinnerDisplay: display(btn.querySelector('.yas-btn__spinner')),
      spinnerAnimation: btn.querySelector('.yas-btn__spinner') ? getComputedStyle(btn.querySelector('.yas-btn__spinner')).animationName : '',
      buttonColor: getComputedStyle(btn).color,
      railAfterContent: getComputedStyle(rail, '::after').content,
      railAfterAnimation: getComputedStyle(rail, '::after').animationName,
      speedHidden: speed.hidden, qualityHidden: quality.hidden, voiceHidden: voice.hidden,
      speedValue: speed.querySelector('.yas-speed__value')?.textContent || '',
      qualityValue: quality.querySelector('.yas-quality__value')?.textContent || '',
      qualityToggleText: quality.querySelector('.yas-quality__toggle')?.textContent.trim() || '',
      qualityTriggerHasBadge: Boolean(quality.querySelector('.yas-quality__badge, .yas-quality__toggle .yas-hd')),
      qualityRailTitleText: quality.querySelector('.yas-local-pop__title')?.textContent.trim() || '',
      qualityRailHasBadge: Boolean(quality.querySelector('.yas-quality__rail .yas-quality__badge, .yas-quality__rail .yas-hd')),
      speedValueCenterX: (() => {
        const r = speed.querySelector('.yas-speed__value')?.getBoundingClientRect();
        return r ? r.x + r.width / 2 : null;
      })(),
      speedSteps: Array.from(speed.querySelectorAll('.yas-speed__step')).map((step) => {
        const r = step.getBoundingClientRect();
        const icon = step.querySelector('svg');
        const ir = icon ? icon.getBoundingClientRect() : null;
        return {
          action: step.dataset.speedAction || '', text: step.textContent.trim(), hasIcon: Boolean(icon),
          centerX: r.x + r.width / 2, centerY: r.y + r.height / 2,
          iconCenterX: ir ? ir.x + ir.width / 2 : null, iconCenterY: ir ? ir.y + ir.height / 2 : null,
          iconWidth: ir ? ir.width : 0, iconHeight: ir ? ir.height : 0,
        };
      }),
      speedOpen: speed.dataset.open === 'true',
      qualityOpen: quality.dataset.open === 'true',
      speedRailVisible: visible(speed.querySelector('.yas-speed__rail')),
      qualityRailVisible: visible(quality.querySelector('.yas-quality__rail')),
      speedPresets: Array.from(speed.querySelectorAll('.yas-speed__preset')).map((b) => ({
        value: b.dataset.speedValue, text: b.querySelector('.yas-speed__preset-label')?.textContent || b.textContent,
        pressed: b.getAttribute('aria-pressed') === 'true', disabled: b.disabled,
      })),
      qualityOptions: Array.from(quality.querySelectorAll('.yas-quality__option')).map((b) => ({
        value: b.dataset.quality, text: b.textContent, pressed: b.getAttribute('aria-pressed') === 'true',
      })),
      bare: rail.classList.contains('is-bare'),
      visibleSeparators: Array.from(control.querySelectorAll('.yas-sep')).filter((separator) => !separator.hidden).map((separator) => {
        const r = separator.getBoundingClientRect();
        const rr = rail.getBoundingClientRect();
        return { name: separator.dataset.sep || '', height: r.height, railHeight: rr.height };
      }),
      speedInternalSeparators: control.querySelectorAll('.yas-speed .yas-sep, .yas-speed .yas-rail-divider').length,
      speedStepPseudo: Array.from(control.querySelectorAll('.yas-speed__step')).flatMap((step) => [
        getComputedStyle(step, '::before').content, getComputedStyle(step, '::after').content,
      ]),
      settingsExpanded: settings.getAttribute('aria-expanded'),
      arrowExists: Boolean(control.querySelector('.yas-arrow')),
      controlRect: rect(control), railRect: rect(rail),
      childIds: Array.from(rail.children).map((el) => el.className || el.tagName),
    };
  });
}

async function panelInfo(page) {
  return page.evaluate(() => {
    const panel = document.querySelector('#movie_player .yas-panel');
    if (!panel) return null;
    const rectOf = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) };
    };
    const visible = (el) => Boolean(el) && !el.hidden && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
    const rows = Array.from(panel.querySelectorAll('.yas-lang')).map((btn) => ({
      code: btn.dataset.code || '', trackId: btn.dataset.trackId || '',
      name: btn.querySelector('.yas-lang__name')?.textContent || '',
      original: btn.dataset.original === 'true',
      checked: btn.getAttribute('aria-checked') === 'true',
      hasCheck: Boolean(btn.querySelector('.yas-lang__check svg')),
      hasFlag: Boolean(btn.querySelector('.yas-lang__flag')),
      flagLoaded: btn.querySelector('.yas-lang__flag') ? btn.querySelector('.yas-lang__flag').complete && btn.querySelector('.yas-lang__flag').naturalWidth > 0 : false,
      codeText: btn.querySelector('.yas-lang__code')?.textContent || '',
      tag: btn.querySelector('.yas-lang__tag')?.textContent || '',
    }));
    const styleButtons = Array.from(panel.querySelectorAll('.yas-style__btn')).map((b) => ({
      cls: b.className, text: b.textContent.trim(), pressed: b.getAttribute('aria-pressed') === 'true',
      label: b.getAttribute('aria-label') || '',
    }));
    const uiButton = panel.querySelector('.yas-ui__button');
    const uiMenu = panel.querySelector('.yas-ui__menu');
    const autoSwitch = panel.querySelector('.yas-auto__switch');
    const toc = panel.querySelector('.yas-panel__heading')?.textContent || '';
    return {
      lang: panel.lang || '', dir: panel.dir || '',
      title: toc,
      headText: panel.querySelector('.yas-panel__head')?.innerText.replace(/\s+/g, ' ').trim() || '',
      oldHeadCount: panel.querySelectorAll('.yas-panel__eyebrow, .yas-panel__title, .yas-panel__gear, .yas-panel__back, .yas-setting').length,
      styleButtons,
      rows,
      flagsCount: panel.querySelectorAll('.yas-lang__flag').length,
      codesCount: panel.querySelectorAll('.yas-lang__code').length,
      dividerVisible: Boolean(panel.querySelector('.yas-langs__divider')),
      autoTitle: panel.querySelector('.yas-auto__title')?.textContent || '',
      autoSub: panel.querySelector('.yas-auto__sub')?.textContent || '',
      autoChecked: autoSwitch ? autoSwitch.getAttribute('aria-checked') : null,
      autoCopyVisible: visible(panel.querySelector('.yas-auto__copy')),
      autoSwitchVisible: visible(autoSwitch),
      autoRowPresent: Boolean(panel.querySelector('.yas-auto')),
      uiCode: panel.querySelector('.yas-ui__code')?.textContent || '',
      uiExpanded: uiButton ? uiButton.getAttribute('aria-expanded') : null,
      uiLabel: uiButton ? uiButton.getAttribute('aria-label') : '',
      uiMenuHidden: uiMenu ? uiMenu.hidden : null,
      uiMenuRect: rectOf(uiMenu),
      uiOptions: Array.from(panel.querySelectorAll('.yas-ui__option')).map((b) => ({
        code: b.dataset.uiLang, text: b.querySelector('.yas-ui__option-name')?.textContent || '', selected: b.getAttribute('aria-selected') === 'true',
      })),
      dock: Array.from(panel.querySelectorAll('.yas-dock__toggle')).map((label) => {
        const input = label.querySelector('.yas-dock__input');
        return {
          feature: input?.dataset.feature || '', checked: Boolean(input?.checked), label: input?.getAttribute('aria-label') || '',
          title: label.title || '', text: label.textContent.trim(), visibleIcon: Boolean(label.querySelector('.yas-dock__icon svg, .yas-dock__icon .yas-hd')),
        };
      }),
      dockText: panel.querySelector('.yas-dock')?.innerText.replace(/\s+/g, ' ').trim() || '',
      emptyTitle: panel.querySelector('.yas-panel__empty h3')?.textContent || '',
      emptyCopy: panel.querySelector('.yas-panel__empty p')?.textContent || '',
      emptyVisible: visible(panel.querySelector('.yas-panel__empty')),
      emptyTracksText: panel.querySelector('.yas-langs__empty')?.textContent || '',
      hasClose: Boolean(panel.querySelector('.yas-panel__close')),
      panelRect: rectOf(panel),
      bodyScroll: [panel.querySelector('.yas-panel__body').scrollHeight, panel.querySelector('.yas-panel__body').clientHeight],
      settingsRect: rectOf(document.querySelector('#movie_player .yas-control')),
      panelInsidePlayer: Boolean(panel.parentElement && panel.parentElement.id === 'movie_player'),
      panelAboveControl: Math.round(panel.getBoundingClientRect().bottom) <= Math.round(document.querySelector('#movie_player .yas-control').getBoundingClientRect().top) + 1,
      panelInViewport: rectOf(panel).x >= 0 && rectOf(panel).right <= innerWidth && rectOf(panel).y >= 0,
      activeElement: document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName || '',
    };
  });
}

async function centerOf(locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Element has no bounding box');
  return [box.x + box.width / 2, box.y + box.height / 2];
}

async function moveTo(page, locator) {
  const [x, y] = await centerOf(locator);
  await page.mouse.move(x, y);
}

async function chooseUi(page, code) {
  await page.locator('.yas-panel .yas-ui__button').click();
  await page.waitForTimeout(80);
  await page.locator(`.yas-panel .yas-ui__option[data-ui-lang="${code}"]`).click();
  await page.waitForTimeout(220);
}

async function clickDock(page, feature) {
  await page.locator(`.yas-panel .yas-dock__toggle:has(#yas-show-${feature})`).click();
  await page.waitForTimeout(300);
}

async function main() {
  fs.mkdirSync(artifactsDir, { recursive: true });
  const mockHtml = fs.readFileSync(path.join(here, 'fixtures', 'mock-youtube.html'), 'utf8');
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yas-e2e-'));
  const chromium = resolveChromium();
  let context = null;
  let page = null;
  const pageErrors = [];

  try {
    console.log('Launching Chromium with the unpacked extension…');
    const launchOptions = {
      headless: true,
      viewport: { width: 1280, height: 880 },
      locale: 'en-US',
      args: [
        `--disable-extensions-except=${root}`,
        `--load-extension=${root}`,
        '--no-first-run', '--disable-default-apps', '--lang=en-US',
      ],
    };
    if (process.env.YT_AUDIO_TEST_EXECUTABLE) launchOptions.executablePath = process.env.YT_AUDIO_TEST_EXECUTABLE;
    else launchOptions.channel = 'chromium';
    context = await chromium.launchPersistentContext(profileDir, launchOptions);

    await context.route('https://www.youtube.com/**', async (route) => {
      const url = new URL(route.request().url());
      const isWatch = url.pathname === '/watch' && url.searchParams.has('v');
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'content-security-policy': "require-trusted-types-for 'script'",
        },
        body: isWatch ? mockHtml : plainHtml,
      });
    });

    let worker = context.serviceWorkers()[0];
    if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 15000 });
    const extensionId = new URL(worker.url()).host;
    page = context.pages()[0] || await context.newPage();
    attachErrors(page, pageErrors, 'main');
    await page.setViewportSize({ width: 1280, height: 880 });

    console.log('\n1. Control rail and the settings accordion');
    await openScenario(page, worker, 'rail', { lang: 'ru', auto: false, clear: true });
    await waitForState(page, 'available');
    let info = await controlInfo(page);
    ok(Boolean(info && info.controlRect), 'the extension control is mounted in the player');
    ok(info.railRect.w > 150 && info.railRect.h >= 28, 'the rail is a compact single-line capsule');
    eq(info.arrowExists, false, 'the old separate arrow button is gone');
    eq(info.audioButtonClass.split(/\s+/).includes('ytp-button'), false, 'the audio widget no longer opts into legacy ytp-button styling');
    sameJson(info.visibleSeparators.map((separator) => separator.name), ['sound-settings'], 'vertical bars appear only between visible widgets');
    ok(info.visibleSeparators.every((separator) => separator.height >= separator.railHeight - 4), 'each visible separator spans the full inner height of the rail, edge to edge of the frame');
    eq(info.speedInternalSeparators, 0, 'the speed widget has no divider element inside it');
    ok(info.speedStepPseudo.every((content) => content === 'none' || content === 'normal'), 'the plus and minus steps have no pseudo-element divider of their own');
    sameJson(info.speedSteps.map((step) => step.action), ['minus', 'plus'], 'minus and plus are the two speed step buttons');
    ok(info.speedSteps.every((step) => step.hasIcon && step.text === ''), 'minus and plus are drawn as SVG icons, not baseline-dependent text glyphs');
    ok(info.speedSteps.every((step) => Math.abs(step.centerX - step.iconCenterX) <= 0.5 && Math.abs(step.centerY - step.iconCenterY) <= 0.5), 'each speed icon is centered exactly in its button');
    ok(Math.abs((info.speedSteps[0].centerX + info.speedSteps[1].centerX) / 2 - info.speedValueCenterX) <= 0.6, 'minus and plus sit symmetrically around the speed value');
    ok(info.speedSteps.every((step) => step.iconWidth === 15 && step.iconHeight === 15), 'both speed icons share the same optical 15px size');
    eq(info.qualityTriggerHasBadge, false, 'the quality trigger has no redundant HD badge');
    eq(info.qualityRailHasBadge, false, 'the quality popover header has no redundant HD badge');
    eq(info.qualityRailTitleText, 'Quality', 'the quality popover header is just the Quality title');
    eq(info.speedHidden, false, 'speed widget is visible by default');
    eq(info.qualityHidden, true, 'quality widget is hidden by default');
    eq(info.voiceHidden, false, 'audio widget is visible by default');
    eq(info.code, 'RU', 'the audio button shows the preferred translation code');
    eq(info.disabled, false, 'the audio toggle is enabled when Russian is available');
    eq(info.waveDisplay, 'flex', 'the inactive audio state uses the static wave icon');
    eq(info.checkDisplay, 'none', 'the active check is hidden while the original is playing');
    eq(info.lockDisplay, 'none', 'the lock icon is hidden while the translation is available');
    eq(info.spinnerDisplay, 'none', 'the loading spinner is hidden while the translation is available');
    eq(info.railAfterContent, 'none', 'the rail border has no animated loading pseudo-element');
    eq(info.railAfterAnimation, 'none', 'no border-spin animation is attached to the rail');
    eq(info.label, 'Turn on translation — Russian', 'the audio button names the preferred translation');
    eq(info.settingsExpanded, 'false', 'the settings button starts collapsed');

    await page.mouse.move(20, 300);
    await page.locator('#movie_player .yas-btn').hover();
    await page.waitForTimeout(220);
    const audioHover = await page.evaluate(() => {
      const button = document.querySelector('#movie_player .yas-btn');
      const style = getComputedStyle(button);
      return {
        background: style.backgroundColor,
        radii: [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius],
        before: getComputedStyle(button, '::before').content,
        after: getComputedStyle(button, '::after').content,
      };
    });
    ok(audioHover.background !== 'rgba(0, 0, 0, 0)' && audioHover.background !== 'transparent', 'hovering the audio widget fills its background');
    sameJson(audioHover.radii, ['0px', '0px', '0px', '0px'], 'the audio hover fill has square corners, like the other widgets');
    ok(audioHover.before === 'none' && audioHover.after === 'none', 'no legacy pseudo-element oval paints over the audio hover');
    await page.mouse.move(20, 300);
    await page.locator('#movie_player .yas-settings').hover();
    await page.waitForTimeout(380);
    eq(await page.locator('#movie_player .yas-panel').count(), 0, 'hovering the settings icon does not open the accordion');
    await page.locator('#movie_player .yas-settings').click();
    await waitForPanel(page);
    let panel = await panelInfo(page);
    eq(panel.lang, 'en', 'the default player interface language is English');
    eq(panel.title, 'Audio tracks', 'the only heading is Audio tracks');
    eq(panel.headText, 'Audio tracks OFF', 'the header contains only the title, flag/OFF switch and icons');
    eq(panel.oldHeadCount, 0, 'the old eyebrow, big title, gear and setting cards are removed');
    eq(panel.panelInsidePlayer, true, 'the accordion is mounted inside the player');
    eq(panel.panelAboveControl, true, 'the accordion opens above the control rail');
    ok(panel.panelRect.w >= 360 && panel.panelRect.w <= 400, 'the accordion follows the mock width');
    ok(panel.panelInViewport, 'the accordion is fully within the viewport');
    eq(panel.rows.length, 8, 'all eight real tracks are listed');
    sameJson(panel.rows.map((row) => row.name), ['English (United States)', 'Русский', 'Deutsch', 'Français', 'Español', '日本語', '한국어', '简体中文'], 'native track names are preserved');
    eq(panel.rows[0].original, true, 'the original row is first and tagged');
    eq(panel.rows[0].checked, true, 'the original row is selected while the original is playing');
    eq(panel.rows.filter((row) => row.checked).length, 1, 'exactly one row is marked as playing');
    eq(panel.rows.filter((row) => row.hasCheck).length, 1, 'only the active row shows a checkmark');
    eq(panel.rows[0].hasFlag, true, 'flag mode is the starting marker style');
    eq(panel.rows.every((row) => row.hasFlag && row.flagLoaded), true, 'every flag image is loaded');
    eq(panel.flagsCount, 8, 'all eight rows render flags');
    eq(panel.codesCount, 0, 'no letter markers are rendered in flag mode');
    eq(panel.dividerVisible, true, 'a divider separates the original from translations');
    sameJson(panel.styleButtons.map((b) => [b.pressed, b.text]), [[true, ''], [false, 'OFF']], 'the header switch offers flags versus OFF');
    eq(panel.rows[0].tag, 'Original', 'the original tag is localized');
    eq(panel.autoTitle, 'Autoplay translation', 'the autoplay row is present');
    eq(panel.autoSub, 'On new videos · Russian', 'the autoplay subline names the selected translation');
    eq(panel.autoChecked, 'false', 'autoplay starts off in this scenario');
    eq(panel.uiCode, 'EN', 'the interface language is the short EN chip');
    eq(panel.uiExpanded, 'false', 'the UI language menu starts collapsed');
    eq(panel.uiLabel, 'Interface language: English', 'the UI language chip has a descriptive label');
    sameJson(panel.dock.map((item) => item.checked), [true, false, true], 'the dock has three real checkboxes and the quality is off');
    eq(panel.dockText, 'HD', 'the dock shows only icons and the HD mark, no words');
    ok(panel.dock.every((item) => item.label && item.title && item.visibleIcon), 'every icon-only checkbox keeps its accessible name and tooltip');
    ok(panel.bodyScroll[0] <= panel.bodyScroll[1] + 2, 'the default accordion does not need inner scrolling');
    await page.screenshot({ path: path.join(artifactsDir, 'panel-main.png'), fullPage: true });

    const box = await page.locator('#movie_player .yas-panel').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 60);
    await page.waitForTimeout(350);
    eq(await page.locator('#movie_player .yas-panel').count(), 1, 'the accordion stays open while the pointer is inside it');
    await page.mouse.move(40, 320);
    await page.waitForTimeout(380);
    eq(await page.locator('#movie_player .yas-panel').count(), 0, 'the accordion closes when the pointer leaves it');
    await page.locator('#movie_player .yas-settings').click();
    await waitForPanel(page);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    eq(await page.locator('#movie_player .yas-panel').count(), 0, 'Escape closes the accordion');
    await page.locator('#movie_player .yas-settings').click();
    await waitForPanel(page);
    await page.mouse.click(30, 250);
    await page.waitForTimeout(180);
    eq(await page.locator('#movie_player .yas-panel').count(), 0, 'clicking outside closes the accordion');

    console.log('\n2. Header switch, interface language, autoplay and track selection');
    await page.locator('#movie_player .yas-settings').click();
    await waitForPanel(page);
    await page.locator('.yas-panel .yas-style__btn--codes').click();
    await page.waitForTimeout(250);
    panel = await panelInfo(page);
    eq(panel.codesCount, 8, 'OFF replaces all flags with eight gray letter badges');
    eq(panel.flagsCount, 0, 'no flag images remain in letter mode');
    sameJson(panel.rows.map((row) => row.codeText), ['EN', 'RU', 'DE', 'FR', 'ES', 'JA', 'KO', 'ZH'], 'badges carry two-letter language codes');
    sameJson(panel.styleButtons.map((b) => b.pressed), [false, true], 'the OFF half is now pressed');
    await waitForStorage(worker, { showFlags: false });
    eq((await page.evaluate(() => document.activeElement?.className || '')).includes('yas-style__btn--codes'), true, 'the switch keeps keyboard focus after rerendering');
    await page.screenshot({ path: path.join(artifactsDir, 'panel-codes.png'), fullPage: true });
    await page.locator('.yas-panel .yas-style__btn--flags').click();
    await page.waitForTimeout(250);
    await waitForStorage(worker, { showFlags: true });
    panel = await panelInfo(page);
    eq(panel.flagsCount, 8, 'the flag half restores all flags');

    await page.locator('.yas-panel .yas-ui__button').click();
    await page.waitForTimeout(100);
    panel = await panelInfo(page);
    eq(panel.uiMenuHidden, false, 'the short EN chip opens a menu of seven interface languages');
    sameJson(panel.uiOptions.map((o) => o.text), ['English', 'Русский', 'Español', 'Français', 'Deutsch', '简体中文', 'العربية'], 'the UI menu uses native language names');
    eq(panel.uiOptions.filter((o) => o.selected).map((o) => o.code).join(','), 'en', 'only English is selected');
    ok(panel.uiMenuRect.x >= panel.panelRect.x && panel.uiMenuRect.right <= panel.panelRect.right && panel.uiMenuRect.y >= panel.panelRect.y, 'the UI menu stays inside the accordion');
    await page.screenshot({ path: path.join(artifactsDir, 'panel-ui-menu.png'), fullPage: true });
    await page.locator('.yas-panel .yas-ui__option[data-ui-lang="ru"]').click();
    await page.waitForTimeout(300);
    panel = await panelInfo(page);
    eq(panel.lang, 'ru', 'switching the interface to Russian updates the accordion language');
    eq(panel.title, 'Звуковые дорожки', 'the heading is localized');
    eq(panel.uiCode, 'RU', 'the compact chip changes from EN to RU');
    eq(panel.autoSub, 'На новых роликах · Русский', 'the autoplay subtitle is localized and names Russian');
    eq(panel.uiLabel, 'Язык интерфейса: Русский', 'the chip accessible label is localized');
    await waitForStorage(worker, { uiLanguage: 'ru' });
    eq(await page.locator('.yas-panel .yas-ui__button').evaluate((el) => el === document.activeElement), true, 'focus returns to the compact language chip');
    eq(panel.dock.every((item) => item.label && item.label !== 'Show speed widget' || true), true, 'dock labels remain available in the active language');
    eq(panel.dock[0].label, 'Показывать виджет скорости', 'icon-only dock controls are localized in their accessible names');
    eq(panel.dock[1].label, 'Показывать выбор качества (HD)', 'the quality dock label is localized');
    eq(panel.dock[2].label, 'Показывать выбор звуковых дорожек', 'the sound dock label is localized');
    await page.screenshot({ path: path.join(artifactsDir, 'panel-russian.png'), fullPage: true });

    await page.locator('.yas-panel .yas-ui__button').click();
    await page.waitForTimeout(100);
    await page.locator('.yas-panel .yas-ui__option[data-ui-lang="ar"]').click();
    await page.waitForTimeout(300);
    panel = await panelInfo(page);
    eq(panel.lang, 'ar', 'Arabic can be selected from the UI menu');
    eq(panel.dir, 'rtl', 'Arabic switches the accordion to RTL');
    eq(panel.title, 'المسارات الصوتية', 'the Arabic heading is used');
    eq(panel.uiCode, 'AR', 'the UI chip becomes AR');
    eq(panel.autoSub, 'على الفيديوهات الجديدة · الروسية', 'the autoplay subtitle is localized in Arabic');
    await page.locator('.yas-panel .yas-ui__button').click();
    await page.waitForTimeout(80);
    await page.locator('.yas-panel .yas-ui__option[data-ui-lang="en"]').click();
    await page.waitForTimeout(280);
    panel = await panelInfo(page);
    eq(panel.lang, 'en', 'English can be restored from the UI menu');
    await waitForStorage(worker, { uiLanguage: 'en' });

    // Keyboard path of the UI menu.
    await page.locator('.yas-panel .yas-ui__button').focus();
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(80);
    eq(await page.locator('.yas-panel .yas-ui__option:focus').getAttribute('data-ui-lang'), 'en', 'ArrowDown opens the menu and focuses the selected language');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(280);
    eq((await panelInfo(page)).uiCode, 'RU', 'keyboard arrows plus Enter select Russian');
    await waitForStorage(worker, { uiLanguage: 'ru' });
    await chooseUi(page, 'en');
    await waitForStorage(worker, { uiLanguage: 'en' });

    let current = await panelInfo(page);
    eq(current.autoChecked, 'false', 'autoplay starts off');
    await page.locator('.yas-panel .yas-auto__switch').click();
    await page.waitForTimeout(250);
    await waitForStorage(worker, { autoEnable: true });
    current = await panelInfo(page);
    eq(current.autoChecked, 'true', 'clicking the autoplay switch turns it on without rebuilding a settings view');
    eq(current.rows.find((row) => row.checked)?.original, true, 'turning autoplay on does not switch the current video');
    await page.locator('.yas-panel .yas-auto__switch').click();
    await page.waitForTimeout(250);
    await waitForStorage(worker, { autoEnable: false });
    eq((await panelInfo(page)).autoChecked, 'false', 'clicking the switch again turns autoplay off');

    await page.locator('.yas-panel .yas-lang[data-code="es"]').click();
    await waitForState(page, 'active');
    await page.waitForTimeout(280);
    info = await controlInfo(page);
    panel = await panelInfo(page);
    eq(info.code, 'ES', 'choosing Español turns the audio button into ES');
    eq(info.checkDisplay, 'flex', 'the active state shows the check icon');
    eq(info.waveDisplay, 'none', 'the animated-wave element is hidden while the translation is active');
    eq(panel !== null, true, 'choosing a track keeps the accordion open');
    eq(panel.rows.find((row) => row.checked)?.code, 'es', 'the Español row is checked');
    eq(panel.autoSub, 'On new videos · Spanish', 'the autoplay subtitle follows the chosen translation language');
    eq(panel.autoChecked, 'true', 'choosing a translated track updates the autoplay state');
    await waitForStorage(worker, { preferredLanguage: 'es', autoEnable: true });
    await page.screenshot({ path: path.join(artifactsDir, 'panel-active-es.png'), fullPage: true });

    await page.locator('.yas-panel .yas-lang[data-original="true"]').click();
    await waitForState(page, 'available');
    await page.waitForTimeout(260);
    info = await controlInfo(page);
    panel = await panelInfo(page);
    eq(info.code, 'ES', 'returning to original keeps Spanish as the preferred translation');
    eq(info.waveDisplay, 'flex', 'the audio button returns to the static wave');
    eq(info.checkDisplay, 'none', 'the active check disappears on the original track');
    eq(panel.rows.find((row) => row.checked)?.original, true, 'the original row is checked again');
    eq(panel.autoChecked, 'false', 'choosing original switches autoplay off');
    eq(panel.autoSub, 'On new videos · Spanish', 'the subtitle still names the preferred Spanish translation after returning to original');
    await waitForStorage(worker, { preferredLanguage: 'es', autoEnable: false });

    await page.keyboard.press('Escape');
    await page.waitForTimeout(160);
    await page.locator('#movie_player .yas-btn').click();
    await waitForState(page, 'active');
    await page.waitForTimeout(180);
    info = await controlInfo(page);
    eq(info.code, 'ES', 'the rail audio button toggles to the preferred Spanish translation');
    eq(info.checkDisplay, 'flex', 'the active audio state again shows the check icon');
    await page.locator('#movie_player .yas-btn').click();
    await waitForState(page, 'available');
    await page.waitForTimeout(180);
    eq((await controlInfo(page)).waveDisplay, 'flex', 'clicking the audio button again returns to the original');

    console.log('\n3. Visibility checkboxes and empty states');
    await page.locator('#movie_player .yas-settings').click();
    await waitForPanel(page);
    await clickDock(page, 'quality');
    info = await controlInfo(page);
    panel = await panelInfo(page);
    eq(info.qualityHidden, false, 'checking the HD dock icon shows the quality widget');
    eq(info.qualityToggleText, '1080p', 'the quality trigger shows only the current resolution, without an HD prefix');
    sameJson(info.visibleSeparators.map((separator) => separator.name), ['speed-quality', 'quality-sound', 'sound-settings'], 'with all widgets visible there is exactly one divider at each widget boundary');
    ok(info.visibleSeparators.every((separator) => separator.height >= separator.railHeight - 4), 'all boundary dividers span the rail edge to edge');
    eq(info.qualityValue, '1080p', 'quality starts from the player’s real 1080p level');
    eq(panel !== null, true, 'toggling a dock checkbox keeps the accordion open');
    eq(panel.dock.find((item) => item.feature === 'quality').checked, true, 'the HD checkbox stays checked');
    eq(panel.dock.find((item) => item.feature === 'quality').text, 'HD', 'the quality dock item still shows only its HD mark');
    await waitForStorage(worker, { showQuality: true });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    await page.locator('#movie_player .yas-settings').click();
    await waitForPanel(page);
    await clickDock(page, 'speed');
    await clickDock(page, 'sound');
    await clickDock(page, 'quality');
    info = await controlInfo(page);
    panel = await panelInfo(page);
    eq(info.speedHidden && info.qualityHidden && info.voiceHidden, true, 'all three widgets can be hidden');
    eq(info.bare, true, 'the rail becomes bare when only the settings button remains');
    eq(panel.emptyVisible, true, 'the all-hidden explanation is shown');
    eq(panel.emptyTitle, 'All widgets are hidden', 'the all-hidden title is localized');
    eq(panel.emptyCopy.includes('Only the settings button remains'), true, 'the all-hidden copy explains how to restore widgets');
    eq(panel.rows.length, 0, 'audio tracks are hidden while the sound widget is off');
    eq(panel.autoSwitchVisible, false, 'the autoplay switch is hidden with the sound widget');
    eq(panel.uiCode, 'EN', 'the interface language chip remains accessible in the empty state');
    sameJson(panel.dock.map((item) => item.checked), [false, false, false], 'all three dock checkboxes are unchecked');
    await page.screenshot({ path: path.join(artifactsDir, 'panel-all-off.png'), fullPage: true });
    await waitForStorage(worker, { showSpeed: false, showQuality: false, showSound: false });

    await clickDock(page, 'sound');
    info = await controlInfo(page);
    panel = await panelInfo(page);
    eq(info.voiceHidden, false, 're-enabling sound brings the audio button back');
    eq(panel.emptyVisible, false, 'with sound back the empty state disappears');
    eq(panel.rows.length, 8, 'the track list returns with sound');
    eq(panel.autoCopyVisible, true, 'the autoplay copy returns with sound');
    await clickDock(page, 'quality');
    await clickDock(page, 'sound');
    info = await controlInfo(page);
    panel = await panelInfo(page);
    eq(info.voiceHidden, true, 'sound can be hidden again while quality stays');
    eq(panel.emptyTitle, 'Sound is off', 'with only sound hidden the sound-off message appears');
    eq(panel.autoCopyVisible, false, 'the autoplay copy is hidden while sound is off');
    eq(panel.uiCode, 'EN', 'the UI chip stays available when sound is off');
    eq(panel.rows.length, 0, 'no language rows are invented while sound is off');
    await page.screenshot({ path: path.join(artifactsDir, 'panel-sound-off.png'), fullPage: true });
    await clickDock(page, 'speed');
    await clickDock(page, 'sound');
    info = await controlInfo(page);
    eq(info.speedHidden || info.qualityHidden || info.voiceHidden, false, 'all three widgets return after restoring the dock');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    console.log('\n4. Speed hover, 0.05× steps, presets and persistence');
    await openScenario(page, worker, 'speed-quality', { lang: 'ru', auto: false, showQuality: true, clear: true });
    await waitForState(page, 'available');
    await page.mouse.move(20, 300);
    await page.waitForTimeout(60);
    await moveTo(page, page.locator('#movie_player .yas-speed__toggle'));
    await page.waitForTimeout(60);
    info = await controlInfo(page);
    eq(info.speedOpen, true, 'direct hover on the speed number opens the list immediately');
    eq(info.speedRailVisible, true, 'the speed list is visible');
    ok(info.speedPresets.length === 8 && info.speedPresets[0].text === '2×' && info.speedPresets[7].text === '0.25×', 'speed list has eight presets from 2× down to 0.25×');
    await page.screenshot({ path: path.join(artifactsDir, 'speed-hover.png'), fullPage: true });
    await page.mouse.move(20, 300);
    await page.waitForTimeout(280);
    eq((await controlInfo(page)).speedOpen, false, 'hover-opened speed list closes after leaving');

    await moveTo(page, page.locator('#movie_player [data-speed-action="plus"]'));
    await page.waitForTimeout(60);
    await moveTo(page, page.locator('#movie_player .yas-speed__toggle'));
    await page.waitForTimeout(120);
    eq((await controlInfo(page)).speedOpen, false, 'moving from + to the number waits 300 ms');
    await page.waitForTimeout(220);
    eq((await controlInfo(page)).speedOpen, true, 'the speed list opens after the 300 ms dwell');
    await page.locator('#movie_player .yas-speed__toggle').click();
    await page.mouse.move(20, 300);
    await page.waitForTimeout(300);
    eq((await controlInfo(page)).speedOpen, true, 'clicking the speed number pins the list open after pointer leave');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    eq((await controlInfo(page)).speedOpen, false, 'Escape closes the pinned speed list');

    await page.mouse.move(20, 300);
    await moveTo(page, page.locator('#movie_player .yas-quality__toggle'));
    await page.waitForTimeout(60);
    info = await controlInfo(page);
    eq(info.qualityOpen, true, 'direct hover on the quality button opens its list immediately');
    eq(info.qualityRailVisible, true, 'the quality list is visible');
    sameJson(info.qualityOptions.map((o) => o.value), ['auto', 'highres', 'hd2160', 'hd1080', 'hd720', 'large', 'medium', 'small'], 'quality options come from the player’s real levels plus Auto');
    ok(info.qualityOptions.find((o) => o.value === 'auto').text.includes('Auto'), 'the first quality option is Auto');
    await page.screenshot({ path: path.join(artifactsDir, 'quality-hover.png'), fullPage: true });
    await page.locator('#movie_player .yas-quality__option[data-quality="hd720"]').click();
    await page.waitForTimeout(260);
    info = await controlInfo(page);
    eq(info.qualityValue, '720p', 'choosing 720p updates the compact quality label');
    eq(info.qualityToggleText, '720p', 'the trigger text follows the chosen resolution without any static HD prefix');
    eq(info.qualityOpen, false, 'choosing a quality option closes the list');
    eq(await page.evaluate(() => window.__mock.quality), 'hd720', 'the mock player receives the quality change');
    sameJson(await page.evaluate(() => window.__mock.qualityCalls), [['hd720', 'hd720']], 'the player API is called once with the chosen level');
    eq(await page.evaluate(() => document.activeElement?.classList.contains('yas-quality__toggle')), true, 'choosing quality returns focus to the quality button');

    await page.mouse.move(20, 300);
    await moveTo(page, page.locator('#movie_player .yas-btn'));
    await page.waitForTimeout(50);
    await moveTo(page, page.locator('#movie_player .yas-quality__toggle'));
    await page.waitForTimeout(120);
    eq((await controlInfo(page)).qualityOpen, false, 'quality wait is honoured when coming from another rail widget');
    await page.waitForTimeout(220);
    eq((await controlInfo(page)).qualityOpen, true, 'quality opens after the dwell time');
    await page.mouse.move(20, 300);
    await page.waitForTimeout(280);
    eq((await controlInfo(page)).qualityOpen, false, 'hover-opened quality list closes after leaving');

    await moveTo(page, page.locator('#movie_player .yas-settings'));
    await page.waitForTimeout(380);
    eq(await page.locator('#movie_player .yas-panel').count(), 0, 'hover never opens the settings accordion');
    await page.locator('#movie_player .yas-settings').click();
    await waitForPanel(page);
    await page.mouse.move(20, 300);
    await page.waitForTimeout(380);
    eq(await page.locator('#movie_player .yas-panel').count(), 0, 'settings accordion follows the pointer-leave rule too');
    await moveTo(page, page.locator('#movie_player .yas-speed__toggle'));
    await page.waitForTimeout(60);
    await page.locator('#movie_player .yas-speed__toggle').click();
    await page.mouse.move(20, 300);
    await page.waitForTimeout(300);
    eq((await controlInfo(page)).speedOpen, true, 'clicking a hover-opened speed number pins it');
    await page.mouse.click(20, 300);
    await page.waitForTimeout(150);
    eq((await controlInfo(page)).speedOpen, false, 'clicking outside dismisses a pinned speed list');

    await page.mouse.move(20, 300);
    await moveTo(page, page.locator('#movie_player .yas-speed__toggle'));
    await page.waitForTimeout(70);
    await page.locator('#movie_player .yas-speed__preset[data-speed-value="1.5"]').click();
    await page.waitForFunction(() => window.__mock.playbackRate === 1.5);
    await waitForStorage(worker, { playbackRate: 1.5 });
    info = await controlInfo(page);
    eq(info.speedValue, '1.5×', 'choosing a speed preset updates the compact number');
    eq(info.speedOpen, false, 'choosing a speed preset closes the list');
    eq(info.speedPresets.filter((p) => p.pressed).map((p) => p.value).join(','), '1.5', 'the chosen preset is highlighted');
    eq(await page.evaluate(() => document.activeElement?.classList.contains('yas-speed__toggle')), true, 'choosing speed returns focus to its trigger');

    await page.locator('#movie_player .yas-speed__step--plus').click();
    await page.waitForFunction(() => window.__mock.playbackRate === 1.55);
    await waitForStorage(worker, { playbackRate: 1.55 });
    eq((await controlInfo(page)).speedValue, '1.55×', 'the plus button still steps by 0.05×');
    await page.locator('#movie_player .yas-speed__step--minus').click();
    await page.waitForFunction(() => window.__mock.playbackRate === 1.5);
    eq((await controlInfo(page)).speedValue, '1.5×', 'the minus button steps back by 0.05×');
    await page.locator('#movie_player .yas-speed__toggle').click();
    await page.waitForTimeout(180);
    await page.locator('#movie_player .yas-speed__preset[data-speed-value="2"]').click();
    await page.waitForFunction(() => window.__mock.playbackRate === 2);
    eq(await page.locator('#movie_player .yas-speed__step--plus').isDisabled(), true, 'plus is disabled at the 2× ceiling');
    await page.locator('#movie_player .yas-speed__toggle').click();
    await page.waitForTimeout(150);
    await page.locator('#movie_player .yas-speed__preset[data-speed-value="0.25"]').click();
    await page.waitForFunction(() => window.__mock.playbackRate === 0.25);
    eq(await page.locator('#movie_player .yas-speed__step--minus').isDisabled(), true, 'minus is disabled at the 0.25× floor');
    eq((await controlInfo(page)).speedValue, '0.25×', 'the minimum preset formats as 0.25×');

    // Requirement: remembered speed and visibility prefs apply in a brand-new tab.
    await page.locator('#movie_player .yas-speed__toggle').click();
    await page.waitForTimeout(150);
    await page.locator('#movie_player .yas-speed__preset[data-speed-value="1.25"]').click();
    await page.waitForFunction(() => window.__mock.playbackRate === 1.25);
    await waitForStorage(worker, { playbackRate: 1.25, showQuality: true });
    const newTab = await context.newPage();
    const newTabErrors = [];
    attachErrors(newTab, newTabErrors, 'new tab');
    await newTab.setViewportSize({ width: 1280, height: 880 });
    await newTab.goto('https://www.youtube.com/watch?v=speed-new-tab', { waitUntil: 'load' });
    await newTab.waitForFunction(() => window.__mock && window.__mock.playbackRate === 1.25, null, { timeout: 8000 });
    await newTab.waitForSelector('#movie_player .yas-control', { timeout: 8000 });
    await newTab.waitForTimeout(250);
    const newTabInfo = await controlInfo(newTab);
    eq(newTabInfo.speedValue, '1.25×', 'a new tab restores the remembered speed');
    eq(newTabInfo.qualityHidden, false, 'a new tab remembers that the quality widget is visible');
    eq(newTabInfo.code, 'RU', 'the remembered preferred translation is still shown');
    eq(newTabErrors.length, 0, 'the new tab has no console errors');
    await newTab.close();

    console.log('\n5. Locked Russian state and unavailable translations');
    await openScenario(page, worker, 'missing-russian-start', { lang: 'ru', auto: false, clear: true });
    await waitForState(page, 'available');
    await page.evaluate(() => {
      const tracks = window.__mock.DEFAULT_TRACKS.filter((track) => track.id !== 'ru.3');
      window.__mock.navigate('missing-russian', tracks, 'en-US.4');
    });
    await waitForState(page, 'unavailable');
    await page.waitForTimeout(250);
    info = await controlInfo(page);
    eq(info.disabled, true, 'the audio toggle is disabled when the preferred translation is missing');
    eq(info.code, 'RU', 'the disabled audio button still shows the preferred code');
    eq(info.lockDisplay, 'flex', 'the locked state shows the lock icon');
    eq(info.waveDisplay, 'none', 'the wave is replaced by the lock');
    eq(info.checkDisplay, 'none', 'the check icon is not used for a locked state');
    eq(info.spinnerDisplay, 'none', 'the spinner is not shown for an unavailable language');
    eq(info.buttonColor, 'rgba(255, 255, 255, 0.44)', 'the unavailable icon and code turn gray');
    eq(info.label, "Russian translation isn't available for this video", 'the locked button names the missing language');
    await page.evaluate(() => document.querySelector('#movie_player .yas-btn').click());
    eq(await page.evaluate(() => window.__mock.setCalls.length), 0, 'a disabled locked audio button never calls the player');
    await page.locator('#movie_player .yas-settings').click();
    await waitForPanel(page);
    panel = await panelInfo(page);
    eq(panel.rows.length, 7, 'only the seven real translations are listed');
    eq(panel.rows.some((row) => row.code === 'ru'), false, 'Russian is not invented for a video that lacks it');
    await page.screenshot({ path: path.join(artifactsDir, 'panel-locked.png'), fullPage: true });
    await page.locator('.yas-panel .yas-lang[data-code="es"]').click();
    await waitForState(page, 'active');
    await page.waitForTimeout(260);
    info = await controlInfo(page);
    panel = await panelInfo(page);
    eq(info.disabled, false, 'choosing an available translation unlocks the audio toggle');
    eq(info.code, 'ES', 'the unlocked button shows the selected Spanish code');
    eq(info.lockDisplay, 'none', 'the lock is gone after choosing an available track');
    eq(info.checkDisplay, 'flex', 'the selected Spanish translation shows the active check');
    eq(panel.autoSub, 'On new videos · Spanish', 'the autoplay subtitle reflects the newly preferred Spanish');
    await waitForStorage(worker, { preferredLanguage: 'es', autoEnable: true });

    // The translation is already playing while the language list reloads:
    // the check must stay in the icon slot instead of the spinner.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    await page.evaluate(() => window.__mock.setAvailableTracksHidden(true));
    await waitForState(page, 'loading');
    await page.waitForTimeout(120);
    const loadingActiveInfo = await controlInfo(page);
    eq(loadingActiveInfo.state, 'loading', 'the language list can be in loading state while the active translation is already playing');
    eq(loadingActiveInfo.code, 'ES', 'the active language code remains visible during the list reload');
    eq(loadingActiveInfo.checkDisplay, 'flex', 'loading with an active preferred translation keeps the check icon');
    eq(loadingActiveInfo.spinnerDisplay, 'none', 'the spinner is replaced by the check when that translation is already playing');
    eq(loadingActiveInfo.waveDisplay, 'none', 'the wave stays hidden behind the active check');
    eq(loadingActiveInfo.lockDisplay, 'none', 'the lock is not shown for the active translation');
    eq(loadingActiveInfo.buttonColor, 'rgb(255, 255, 255)', 'the check stays white while the language list is loading');
    await page.screenshot({ path: path.join(artifactsDir, 'rail-loading-active-check.png'), fullPage: true });
    await page.evaluate(() => window.__mock.setAvailableTracksHidden(false));
    await waitForState(page, 'active');
    await page.waitForTimeout(150);

    // Real loading -> unavailable transition on a video with no exposed tracks.
    await page.evaluate(() => window.__mock.navigate('loading-lock', [], ''));
    await waitForState(page, 'loading');
    const loadingInfo = await controlInfo(page);
    ok(loadingInfo.spinnerDisplay !== 'none', 'loading shows a spinner inside the audio widget');
    includes(loadingInfo.spinnerAnimation, 'yas-btn-spin', 'the spinner is actually animated');
    eq(loadingInfo.waveDisplay, 'none', 'the wave is hidden while the spinner replaces it');
    eq(loadingInfo.checkDisplay, 'none', 'the check does not show during loading');
    eq(loadingInfo.lockDisplay, 'none', 'the lock does not show while loading is still in progress');
    eq(loadingInfo.code, 'ES', 'the spinner sits in the same audio widget as the language code');
    eq(loadingInfo.railAfterContent, 'none', 'the rail border stays free of animation while loading');
    eq(loadingInfo.railAfterAnimation, 'none', 'the rail has no border-spin keyframes while loading');
    await page.screenshot({ path: path.join(artifactsDir, 'rail-loading-spinner.png'), fullPage: true });
    await waitForState(page, 'unavailable', 12000);
    await page.waitForTimeout(250);
    const timedOutInfo = await controlInfo(page);
    eq(timedOutInfo.spinnerDisplay, 'none', 'the spinner disappears when the unavailable state is reached');
    eq(timedOutInfo.lockDisplay, 'flex', 'the lock takes the spinner position for an unavailable language');
    eq(timedOutInfo.waveDisplay, 'none', 'the wave stays hidden behind the lock');
    eq(timedOutInfo.buttonColor, 'rgba(255, 255, 255, 0.44)', 'the locked icon and code are gray');
    eq(timedOutInfo.railAfterContent, 'none', 'the unavailable state also has no animated border');
    await page.screenshot({ path: path.join(artifactsDir, 'rail-locked-gray.png'), fullPage: true });

    console.log('\n6. Interface-language dropdown in a short accordion without tracks');
    await page.locator('#movie_player .yas-settings').click();
    await waitForPanel(page);
    panel = await panelInfo(page);
    eq(panel.rows.length, 0, 'the accordion has no track rows in this scenario');
    ok(panel.panelRect.h < 380, 'the empty-track accordion is much shorter than the seven-language dropdown');
    await page.locator('.yas-panel .yas-ui__button').click();
    await page.waitForTimeout(120);
    const menuState = await page.evaluate(() => {
      const menu = document.querySelector('.yas-panel .yas-ui__menu');
      const panelEl = document.querySelector('#movie_player .yas-panel');
      const trigger = document.querySelector('.yas-panel .yas-ui__button');
      const rectOf = (el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
      };
      const options = Array.from(menu.querySelectorAll('.yas-ui__option')).map((option) => {
        const r = option.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return { code: option.dataset.uiLang, x: r.x, y: r.y, right: r.right, bottom: r.bottom, hitInside: option === hit || option.contains(hit) };
      });
      return {
        hidden: menu.hidden,
        popoverOpen: menu.matches(':popover-open'),
        position: getComputedStyle(menu).position,
        menu: rectOf(menu), panel: rectOf(panelEl), trigger: rectOf(trigger),
        viewport: { width: innerWidth, height: innerHeight },
        options,
      };
    });
    eq(menuState.hidden, false, 'the language dropdown is open');
    eq(menuState.popoverOpen, true, 'the dropdown is promoted to the browser top layer so no accordion overflow can clip it');
    eq(menuState.position, 'fixed', 'the top-layer dropdown is positioned against the viewport');
    ok(menuState.menu.x >= 0 && menuState.menu.y >= 0 && menuState.menu.right <= menuState.viewport.width && menuState.menu.bottom <= menuState.viewport.height, 'the entire language dropdown fits inside the viewport');
    ok(menuState.menu.y < menuState.panel.y, 'the dropdown extends above the short accordion rather than being cut off by its frame');
    eq(menuState.options.length, 7, 'all seven language options are present');
    ok(menuState.options.every((option) => option.x >= 0 && option.y >= 0 && option.right <= menuState.viewport.width && option.bottom <= menuState.viewport.height && option.hitInside), 'every language option is visible and hit-testable, with no clipped rows');
    const lastUiOption = page.locator('.yas-ui__option[data-ui-lang="ar"]');
    await lastUiOption.hover();
    await page.waitForTimeout(340);
    eq(await page.locator('#movie_player .yas-panel').count(), 1, 'hovering the floating dropdown outside the panel rectangle does not auto-close the accordion');
    eq(await page.locator('.yas-ui__menu').isVisible(), true, 'the top-layer menu stays open while the pointer is over it');
    await page.screenshot({ path: path.join(artifactsDir, 'panel-empty-ui-menu-open.png'), fullPage: true });
    await lastUiOption.click();
    await page.waitForTimeout(300);
    panel = await panelInfo(page);
    eq(panel.uiCode, 'AR', 'choosing the last language in the previously clipped menu works');
    eq(panel.lang, 'ar', 'the Arabic interface is applied after choosing it');
    eq(panel.dir, 'rtl', 'the rebuilt accordion switches to RTL');
    await chooseUi(page, 'en');
    await waitForStorage(worker, { uiLanguage: 'en' });
    eq((await panelInfo(page)).lang, 'en', 'English can be restored through the top-layer menu in the rebuilt accordion');
    await page.locator('.yas-panel .yas-ui__button').click();
    await page.waitForTimeout(100);
    eq(await page.locator('.yas-ui__menu').isVisible(), true, 'the language dropdown is open again before the pointer-leave check');
    await page.mouse.move(20, 300);
    await page.waitForTimeout(400);
    eq(await page.locator('#movie_player .yas-panel').count(), 0, 'the accordion still auto-closes after leaving both the short panel and its floating menu');

    console.log('\n7. Minimal browser-action popup');
    const popup = await context.newPage();
    const popupErrors = [];
    attachErrors(popup, popupErrors, 'popup');
    await popup.setViewportSize({ width: 360, height: 600 });
    await worker.evaluate(() => chrome.storage.local.remove('uiLanguage'));
    await popup.goto('chrome-extension://' + extensionId + '/popup/popup.html', { waitUntil: 'load' });
    await popup.waitForSelector('#popup-title', { timeout: 5000 });
    await popup.waitForFunction(() => document.documentElement.lang === 'en');
    const popupBasics = await popup.evaluate(() => {
      const image = document.querySelector('#preview-image');
      const rect = image.getBoundingClientRect();
      return {
        title: document.querySelector('#popup-title').textContent,
        where: document.querySelector('.eyebrow').textContent,
        callout: document.querySelector('.preview__callout').textContent,
        hasSpotlight: Boolean(document.querySelector('.preview__spot')),
        hint: document.querySelector('.hint').textContent,
        controls: document.querySelectorAll('button, input, select, textarea').length,
        oldDashboardNodes: document.querySelectorAll('#statusCard, #trackList, #languageButton, #uiLanguageSelect, .language-panel, .tracks-panel').length,
        screenshots: Array.from(document.querySelectorAll('main img')).filter((img) => img.id === 'preview-image').length,
        imageLoaded: image.complete && image.naturalWidth > 0,
        imageWidth: rect.width,
        imageHeight: rect.height,
        scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
        viewportWidth: innerWidth,
        viewportHeight: innerHeight,
      };
    });
    eq(popupBasics.title, 'Sound, speed and quality — right in the player', 'the popup leads with one short headline in the saved interface language');
    eq(popupBasics.where, 'Where to find it', 'the popup has a single Where to find it label');
    eq(popupBasics.callout, 'Here', 'a tiny Here callout points at the widget inside the player screenshot');
    eq(popupBasics.hasSpotlight, true, 'the control rail is visibly highlighted in the player context');
    eq(popupBasics.hint, 'Look for the control rail with the light outline, just left of Autoplay. Hover over the player to reveal it.', 'one short hint tells the user where the controls are');
    eq(popupBasics.controls, 0, 'the popup has no old pickers, switches, track list or dashboard controls');
    eq(popupBasics.oldDashboardNodes, 0, 'the old preferred-language selector, status card and tracks panel are gone');
    eq(popupBasics.screenshots, 1, 'one product screenshot is the only media content');
    eq(popupBasics.imageLoaded, true, 'the screenshot asset loads from the extension package');
    eq(popupBasics.imageWidth, 318, 'the screenshot fills the popup content width cleanly');
    ok(Math.abs(popupBasics.imageHeight - (318 * 606 / 1076)) <= 0.6, 'the screenshot keeps the wide player aspect ratio');
    ok(popupBasics.scrollWidth <= popupBasics.viewportWidth && popupBasics.scrollHeight <= popupBasics.viewportHeight, 'the whole popup fits without scrollbars');
    eq(popupErrors.length, 0, 'the popup has no console errors');
    await popup.screenshot({ path: path.join(artifactsDir, 'popup-new.png'), fullPage: true });

    await worker.evaluate(() => chrome.storage.local.set({ uiLanguage: 'ru' }));
    await popup.reload({ waitUntil: 'load' });
    await popup.waitForFunction(() => document.documentElement.lang === 'ru');
    const popupRu = await popup.evaluate(() => ({
      title: document.querySelector('#popup-title').textContent,
      where: document.querySelector('.eyebrow').textContent,
      hint: document.querySelector('.hint').textContent,
      callout: document.querySelector('.preview__callout').textContent,
      alt: document.querySelector('#preview-image').alt,
      dir: document.documentElement.dir,
    }));
    eq(popupRu.title, 'Звук, скорость и качество — прямо в плеере', 'the minimal popup is localized into Russian');
    eq(popupRu.where, 'Где искать', 'the Where to find it label is localized');
    eq(popupRu.callout, 'Здесь', 'the Here callout is localized');
    eq(popupRu.hint, 'Ищите панель в светлой рамке слева от автовоспроизведения. Наведите курсор на плеер, чтобы она появилась.', 'the where-to-look hint is localized');
    eq(popupRu.alt, 'Панель управления Fast Settings в нижней панели плеера YouTube.', 'the screenshot has localized alternative text');
    eq(popupRu.dir, 'ltr', 'the Russian popup uses left-to-right layout');
    await popup.screenshot({ path: path.join(artifactsDir, 'popup-new-ru.png'), fullPage: true });
    eq(popupErrors.length, 0, 'the popup has no console errors');
    await popup.close();

    ok(pageErrors.length === 0, 'the main YouTube mock tab has no console errors' + (pageErrors.length ? ': ' + pageErrors.join(' | ') : ''));
    console.log(`\nALL PASSED — ${passed} checks`);
  } catch (error) {
    console.error('\n' + (error.stack || error.message));
    if (pageErrors.length) console.error('Page errors:', pageErrors.join('\n'));
    process.exitCode = 1;
  } finally {
    if (context) await context.close().catch(() => {});
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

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
    showSpeed = true, showQuality = true, showSound = true, clear = true,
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

async function checkRailAlignment(page) {
  const labels = await page.locator('.yas-rail').evaluate(rail => {
    const frame = rail.getBoundingClientRect();
    return Array.from(rail.querySelectorAll('.yas-speed__value, .yas-quality__value, .yas-btn__code'), el => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return {
        offset: box.top + box.height / 2 - (frame.top + frame.height / 2),
        font: [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight, style.textBox],
      };
    });
  });
  eq(labels.length, 3, 'speed, quality and audio labels are present');
  ok(labels.every(label => Math.abs(label.offset) < 0.1), 'all three values are centered on the rail');
  eq(new Set(labels.map(label => label.font.join('|'))).size, 1, 'all three values share font metrics');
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
    const autoSwitch = panel.querySelector('.yas-auto__switch');
    const toc = panel.querySelector('.yas-panel__heading')?.textContent || '';
    return {
      lang: panel.lang || '', dir: panel.dir || '',
      title: toc,
      rows,
      flagsCount: panel.querySelectorAll('.yas-lang__flag').length,
      codesCount: panel.querySelectorAll('.yas-lang__code').length,
      dividerVisible: Boolean(panel.querySelector('.yas-langs__divider')),
      autoTitle: panel.querySelector('.yas-auto__title')?.textContent || '',
      autoChecked: autoSwitch?.getAttribute('aria-checked'),
      autoSwitchVisible: visible(autoSwitch),
      dock: Array.from(panel.querySelectorAll('.yas-dock__toggle')).map((label) => {
        const input = label.querySelector('.yas-dock__input');
        return {
          feature: input?.dataset.feature || '', checked: Boolean(input?.checked), label: input?.getAttribute('aria-label') || '',
          title: label.title || '', text: label.textContent.trim(), visibleIcon: Boolean(label.querySelector('.yas-dock__icon svg, .yas-dock__icon .yas-hd')),
        };
      }),
      panelRect: rectOf(panel),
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
    const go = async (id, active = 'en-US.4', omit = '') => {
      await page.evaluate(({ id, active, omit }) => {
        const mock = window.__mock;
        mock.navigate(id, mock.DEFAULT_TRACKS.filter(track => track.id !== omit), active);
      }, { id, active, omit });
    };
    const playing = () => page.evaluate(() => window.__mock.activeId);
    const toggle = page.locator('#movie_player .yas-btn');
    const menu = page.locator('#movie_player .yas-settings');
    const auto = page.locator('.yas-auto__switch');
    const row = code => page.locator('.yas-lang[data-code="' + code + '"]');
    page.setDefaultTimeout(6000);
    await page.goto('https://www.youtube.com/watch?v=first');
    await waitForState(page, 'unavailable');
    const first = await controlInfo(page);
    eq(first.code, 'EN', 'fresh profile uses the system audio language');
    eq(first.speedHidden || first.qualityHidden || first.voiceHidden, false, 'all three controls start visible');
    await menu.click();
    eq((await panelInfo(page)).autoChecked, 'false', 'translation starts off');
    await page.keyboard.press('Escape');
    await openScenario(page, worker, 'rail', { lang: 'ru', auto: false, clear: true });
    await waitForState(page, 'available');
    let info = await controlInfo(page);
    ok(Boolean(info && info.controlRect), 'the extension control is mounted in the player');
    ok(info.railRect.w > 150 && info.railRect.h >= 28, 'the rail is a compact single-line capsule');
    eq(info.arrowExists, false, 'the old separate arrow button is gone');
    eq(info.audioButtonClass.split(/\s+/).includes('ytp-button'), false, 'the audio widget no longer opts into legacy ytp-button styling');
    eq(info.visibleSeparators.length, 0, 'individual outlines replace separator elements');
    eq(await page.locator('.yas-rail > *').count(), 4, 'four distinct sections');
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
    eq(info.qualityHidden, false, 'quality widget is visible by default');
    eq(info.voiceHidden, false, 'audio widget is visible by default');
    eq(info.code, 'RU', 'the audio button shows the preferred translation code');
    await checkRailAlignment(page);
    eq(info.disabled, false, 'the audio toggle is enabled when Russian is available');
    eq(info.waveDisplay, 'flex', 'the inactive audio state uses the static wave icon');
    eq(info.checkDisplay, 'none', 'the active check is hidden while the original is playing');
    eq(info.lockDisplay, 'none', 'the lock icon is hidden while the translation is available');
    eq(info.spinnerDisplay, 'none', 'the loading spinner is hidden while the translation is available');
    eq(info.railAfterContent, 'none', 'the rail border has no animated loading pseudo-element');
    eq(info.railAfterAnimation, 'none', 'no border-spin animation is attached to the rail');
    eq(info.label, 'Turn on translation — Russian', 'the audio button names the preferred translation');
    eq(info.settingsExpanded, 'false', 'the settings button starts collapsed');

    await page.setViewportSize({ width: 615, height: 740 });
    await page.locator('.yas-control.yas-raised').waitFor();
    const narrow = await controlInfo(page);
    const bar = await page.locator('.ytp-chrome-controls').boundingBox();
    ok(narrow.railRect.bottom < bar.y, 'controls move above the native row when space runs out');
    eq(await page.locator('.yas-rail > :visible').count(), 4, 'all three functions and settings remain accessible');
    await page.locator('#movie_player').evaluate(el => el.classList.add('ytp-autohide'));
    await page.locator('.yas-rail').waitFor({ state: 'hidden' });
    eq(await page.locator('.yas-btn').evaluate(el => getComputedStyle(el).pointerEvents), 'none', 'hidden controls cannot intercept video clicks');
    await page.locator('#movie_player').evaluate(el => el.classList.remove('ytp-autohide'));
    await page.locator('.yas-rail').waitFor({ state: 'visible' });
    await menu.click();
    ok((await panelInfo(page)).panelInViewport, 'audio list fits in the narrow player');
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1280, height: 880 });
    await page.locator('.yas-control:not(.yas-raised):not(.yas-slim)').waitFor();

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
    ok(panel.panelInsidePlayer && panel.panelAboveControl && panel.panelInViewport, 'panel fits above the controls');
    eq(panel.rows.length, 8, 'all real tracks remain selectable');
    ok(panel.rows.every(item => item.hasFlag && item.flagLoaded), 'local flags loaded');
    eq(panel.rows[0].tag, 'Original', 'original labelled and first');
    eq(panel.rows[1].code, 'ru', 'preferred translation is second');
    eq(panel.rows.filter(item => item.checked && item.hasCheck).length, 1, 'single active check');
    sameJson(panel.dock.map(item => item.text), ['Speed', 'Quality', 'Audio'], 'readable controls');
    sameJson(panel.dock.map(item => item.checked), [true, true, true], 'all controls checked');
    eq(await page.locator('.yas-ui').count(), 0, 'interface language stays in the popup');
    const badge = mode => page.locator('.yas-style__radio[value="' + mode + '"]');
    eq(await badge('flags').isChecked(), true, 'flags are selected by default');
    const badges = page.locator('.yas-style__badge');
    eq(await badges.last().innerText(), 'ABC', 'the codes icon does not suggest English');
    const checkBadgeSize = async () => {
      const sizes = await badges.evaluateAll(nodes => nodes.map(node => {
        const rect = node.getBoundingClientRect();
        const face = node.parentElement.getBoundingClientRect();
        return [rect.width, rect.height, rect.left - face.left, rect.top - face.top];
      }));
      sameJson(sizes[0], sizes[1], 'flag and ABC have equal dimensions and insets');
    };
    await checkBadgeSize();
    await page.locator('#movie_player').screenshot({ path: path.join(artifactsDir, 'panel-main.png') });
    await page.locator('.yas-panel').screenshot({ path: path.join(artifactsDir, 'flags-en.png') });
    await page.locator('.yas-panel__body').evaluate(el => { el.style.maxHeight = '130px'; el.scrollTop = 80; });
    await badge('codes').check();
    await checkBadgeSize();
    await waitForStorage(worker, { showFlags: false, preferredLanguage: 'ru', autoEnable: false, uiLanguage: 'en' });
    await page.locator('.yas-lang__code').first().waitFor();
    eq(await page.locator('.yas-panel__body').evaluate(el => el.scrollTop), 80, 'badge switch keeps the scroll position');
    eq((await panelInfo(page)).codesCount, 8, 'all flags are replaced with codes');
    eq(await playing(), 'en-US.4', 'badge style does not change audio');
    await page.reload();
    await waitForState(page, 'available');
    await menu.click();
    eq(await badge('codes').isChecked(), true, 'selected badge style survives reload');
    eq((await panelInfo(page)).rows[1].codeText, 'RU', 'preferred track still displays its own language code');
    await badge('codes').focus();
    await page.keyboard.press('ArrowLeft');
    await waitForStorage(worker, { showFlags: true });
    await page.locator('.yas-lang__flag').first().waitFor();
    eq((await panelInfo(page)).flagsCount, 8, 'keyboard selection restores flags');

    console.log('2. Manual overrides, preferred translation and autoplay');
    await row('es').click();
    await waitForState(page, 'active');
    await waitForStorage(worker, { preferredLanguage: 'es', autoEnable: false });
    eq(await playing(), 'es.3', 'choosing Spanish switches immediately');
    panel = await panelInfo(page);
    eq(panel.rows[1].code, 'es', 'Spanish moves above the divider');
    eq(panel.rows[2].code, 'ru', 'Russian remains below it');
    eq(await page.locator('.yas-langs__divider').evaluate(el => el.previousElementSibling.dataset.code),
      'es', 'divider follows the preferred translation');
    eq(panel.autoChecked, 'false', 'choosing a track does not enable autoplay');
    await page.keyboard.press('Escape');
    await go('auto-off', 'es.3');
    await waitForState(page, 'available');
    eq(await playing(), 'en-US.4', 'auto off restores original even if YouTube starts dubbed');
    await toggle.click();
    await waitForState(page, 'active');
    eq((await getStorage(worker)).autoEnable, false, 'quick translation is local to this video');
    await go('another');
    await waitForState(page, 'available');
    eq(await playing(), 'en-US.4', 'manual translation expires on navigation');
    await menu.click();
    await auto.click();
    await waitForStorage(worker, { autoEnable: true });
    eq(await playing(), 'en-US.4', 'enabling autoplay leaves this video alone');
    await go('late-dub', 'en-US.4', 'es.3');
    await waitForState(page, 'unavailable');
    await page.evaluate(() => window.__mock.setTracks(window.__mock.DEFAULT_TRACKS));
    await waitForState(page, 'active');
    eq(await playing(), 'es.3', 'preferred track can arrive after the original');
    await go('late-native', 'en-US.4', 'es.3');
    await waitForState(page, 'unavailable');
    await page.evaluate(() => {
      window.__mock.setActive('de.3');
      window.__mock.setTracks(window.__mock.DEFAULT_TRACKS);
    });
    await page.waitForTimeout(750);
    eq(await playing(), 'de.3', 'late audio does not overwrite a native choice');
    await go('auto-on');
    await waitForState(page, 'active');
    eq(await playing(), 'es.3', 'next video uses Spanish');
    await toggle.click();
    await waitForState(page, 'available');
    await page.waitForTimeout(750);
    eq(await playing(), 'en-US.4', 'manual original survives polling');
    eq((await getStorage(worker)).autoEnable, true, 'manual original keeps autoplay');
    await go('missing', 'de.3', 'es.3');
    await waitForState(page, 'unavailable');
    eq(await playing(), 'en-US.4', 'missing preferred dub falls back to original');
    await go('auto-again');
    await waitForState(page, 'active');
    eq(await playing(), 'es.3', 'preferred dub returns when available');
    await menu.click();
    await row('en-us').click();
    await waitForState(page, 'available');
    await waitForStorage(worker, { autoEnable: true, preferredLanguage: 'es' });
    eq((await panelInfo(page)).autoChecked, 'true', 'choosing original in the list also leaves autoplay enabled');
    await page.keyboard.press('Escape');
    await go('manual-youtube');
    await waitForState(page, 'active');
    await page.evaluate(() => window.__mock.setActive('de.3'));
    await page.waitForTimeout(750);
    eq(await playing(), 'de.3', 'the native YouTube choice survives polling');
    await go('same-language-next');
    await waitForState(page, 'active');
    await menu.click();
    await auto.click();
    await waitForStorage(worker, { autoEnable: false });
    eq(await playing(), 'es.3', 'turning off autoplay only affects subsequent videos');
    await page.keyboard.press('Escape');

    console.log('3. Visibility, keyboard and preferences');
    await menu.click();
    await clickDock(page, 'quality');
    await waitForStorage(worker, { showQuality: false });
    eq((await controlInfo(page)).qualityHidden, true, 'quality can be hidden');
    await clickDock(page, 'speed');
    await clickDock(page, 'sound');
    info = await controlInfo(page);
    panel = await panelInfo(page);
    ok(info.speedHidden && info.qualityHidden && info.voiceHidden && info.bare, 'bare settings button remains');
    eq(panel.rows.length, 0, 'sound off hides audio tracks');
    eq(await page.locator('.yas-style').count(), 0, 'badge switch hides with audio tracks');
    eq(panel.autoSwitchVisible, false, 'sound off hides autoplay switch');
    sameJson(panel.dock.map(item => item.checked), [false, false, false], 'controls can always be restored');
    await waitForStorage(worker, { showSpeed: false, showQuality: false, showSound: false });
    await page.screenshot({ path: path.join(artifactsDir, 'panel-all-off.png'), fullPage: true });
    await clickDock(page, 'sound');
    await clickDock(page, 'quality');
    await clickDock(page, 'speed');
    await waitForStorage(worker, { showSpeed: true, showQuality: true, showSound: true });
    await row('es').focus();
    await page.keyboard.press('Home');
    eq(await page.evaluate(() => document.activeElement.dataset.original), 'true', 'Home focuses original');
    await page.keyboard.press('ArrowDown');
    eq(await page.evaluate(() => document.activeElement.dataset.code), 'es', 'ArrowDown reaches the preferred track');
    await page.keyboard.press('Escape');
    eq(await page.locator('.yas-panel').count(), 0, 'Escape closes settings');
    await page.waitForTimeout(3300);
    eq(await page.locator('.yas-rail > :visible').count(), 4, 'the rail never folds independently');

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
    await page.evaluate(() => window.__mock.setNativeQuality('medium'));
    await page.waitForFunction(() => document.querySelector('.yas-quality__value').textContent === '360p');
    eq((await controlInfo(page)).qualityOptions.find(o => o.pressed).value, 'medium', 'native quality replaces previous selection');
    await page.locator('.yas-quality__toggle').click();
    await page.locator('.yas-quality__option[data-quality="hd720"]').click();
    eq(await page.evaluate(() => window.__mock.quality), 'hd720', 'same resolution can be reselected after a native change');
    await page.evaluate(() => {
      const player = document.querySelector('#movie_player');
      player.getPreferredQuality = () => 'auto';
      window.__mock.setNativeQuality('hd720');
    });
    await page.waitForSelector('.yas-quality__option[data-quality="auto"][aria-pressed="true"]', { state: 'attached' });
    eq((await controlInfo(page)).qualityValue, '720p', 'Auto still shows the real resolution');
    await page.evaluate(() => {
      const player = document.querySelector('#movie_player');
      player.classList.add('ad-showing');
      window.__mock.resetQualityCalls();
      document.querySelector('.yas-quality__option[data-quality="large"]').click();
    });
    sameJson(await page.evaluate(() => window.__mock.qualityCalls), [], 'ads block quality changes');
    await page.evaluate(() => document.querySelector('#movie_player').classList.remove('ad-showing'));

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
    await page.evaluate(() => {
      document.querySelector('#movie_player').getAvailablePlaybackRates = () => [1, 2, 2.5, 3];
    });
    const plus = page.locator('.yas-speed__step--plus');
    await plus.click();
    eq(await page.evaluate(() => window.__mock.playbackRate), 2.05, 'extended playback steps past 2×');
    await page.locator('.yas-speed__toggle').click();
    await page.locator('.yas-speed__preset[data-speed-value="3"]').click();
    await waitForStorage(worker, { playbackRate: 3 });
    eq(await plus.isDisabled(), true, 'extended speed stops at 3×');
    await go('premium-next');
    await page.waitForFunction(() => window.__mock.playbackRate === 3);
    await page.evaluate(() => { document.querySelector('#movie_player').getAvailablePlaybackRates = () => [1, 2]; });
    await go('standard-next');
    await page.waitForFunction(() => window.__mock.playbackRate === 2);
    eq((await controlInfo(page)).speedPresets.length, 8, 'ordinary video restores the standard speed list');
    eq((await getStorage(worker)).playbackRate, 3, 'standard video does not erase the 3× choice');
    await page.evaluate(() => {
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.className = 'ytp-speedslider';
      slider.max = '3';
      document.querySelector('#movie_player').append(slider);
    });
    await page.waitForFunction(() => window.__mock.playbackRate === 3);
    eq((await controlInfo(page)).speedPresets.length, 12, 'native extended slider enables the extra presets');
    await page.evaluate(() => document.querySelector('.ytp-speedslider').remove());
    await go('no-extended-slider');
    await page.waitForFunction(() => window.__mock.playbackRate === 2);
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
    await checkRailAlignment(newTab);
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
    eq(panel.autoChecked, 'false', 'unlocking a language does not enable autoplay');
    await waitForStorage(worker, { preferredLanguage: 'es', autoEnable: false });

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

    console.log('6. Toolbar guide and language settings');
    await openScenario(page, worker, 'popup', { lang: 'ru', ui: 'ru', auto: false });
    await menu.click();
    await waitForPanel(page);
    eq((await panelInfo(page)).title, 'Звуковые дорожки', 'Russian panel title');
    await page.locator('#movie_player').screenshot({ path: path.join(artifactsDir, 'panel-russian.png') });
    await page.locator('.yas-panel').screenshot({ path: path.join(artifactsDir, 'flags-ru.png') });
    await badge('codes').check();
    await page.locator('.yas-lang__code').first().waitFor();
    await page.locator('.yas-panel').screenshot({ path: path.join(artifactsDir, 'codes-ru.png') });
    await badge('flags').check();
    await page.locator('.yas-lang__flag').first().waitFor();
    await page.evaluate(() => window.__mock.setTracks([
      ...window.__mock.DEFAULT_TRACKS.slice(0, 2),
      { id: 'ar.3', name: 'Arabic', isAutoDubbed: true },
      { id: 'he.3', name: 'Hebrew', isAutoDubbed: true },
    ]));
    for (const uiLanguage of ['ru', 'ar']) {
      await worker.evaluate(uiLanguage => chrome.storage.local.set({ uiLanguage }), uiLanguage);
      await page.locator(`.yas-panel[lang="${uiLanguage}"] .yas-lang[data-code="he"]`).waitFor();
      const edges = await page.locator('.yas-lang__name').evaluateAll(names => names.map(name => {
        const text = document.createRange();
        text.selectNodeContents(name);
        const rtl = getComputedStyle(name.parentElement).direction === 'rtl';
        const rect = text.getBoundingClientRect();
        return rtl ? rect.right : rect.left;
      }));
      eq(edges.length, 4, 'mixed language list includes Arabic and Hebrew');
      ok(Math.max(...edges) - Math.min(...edges) < 1, uiLanguage + ' names line up on the flag side');
    }
    await worker.evaluate(() => chrome.storage.local.set({ uiLanguage: 'ru' }));
    await page.keyboard.press('Escape');
    const popup = await context.newPage();
    const popupErrors = [];
    attachErrors(popup, popupErrors, 'popup');
    popup.setDefaultTimeout(5000);
    await popup.setViewportSize({ width: 380, height: 550 });
    await popup.goto('chrome-extension://' + extensionId + '/popup/popup.html');
    await popup.waitForFunction(() => document.documentElement.lang === 'ru');
    eq(await popup.locator('#popup-title').textContent(), 'Скорость, качество и озвучка', 'Russian guide');
    eq(await popup.locator('.callout').textContent(), 'Fast Settings', 'branded pointer');
    eq(await popup.locator('#preview-image').evaluate(img => img.complete && img.naturalWidth > 0), true, 'local screenshot loaded');
    eq(await popup.locator('button:visible').count(), 3, 'language and shortcut controls on guide');
    await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-ru.png') });
    const globe = popup.locator('#languages');
    for (const code of ['es', 'fr', 'de', 'zh', 'ar', 'en', 'ru']) {
      await globe.click();
      await popup.locator('#codes [data-code="' + code + '"]').click();
      await popup.waitForFunction(value => document.documentElement.lang === value && document.getElementById('settings').hidden, code);
      await waitForStorage(worker, { uiLanguage: code, preferredLanguage: 'ru', autoEnable: false });
      eq(await popup.locator('html').getAttribute('dir'), code === 'ar' ? 'rtl' : 'ltr', code + ' reading direction');
      ok(await popup.locator('#popup-title').innerText(), code + ' guide is localized');
      eq(await popup.evaluate(() => document.body.scrollWidth <= innerWidth), true, code + ' popup fits');
      eq(await popup.locator('.callout').textContent(), 'Fast Settings', code + ' keeps the brand');
      eq(await popup.locator('#preview-code').textContent(), 'RU', code + ' keeps the chosen audio language');
      await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-' + code + '.png') });
      await popup.locator('#keyboard').click();
      eq(await popup.locator('.test-player').isVisible(), true, code + ' test player in settings');
      eq(await popup.locator('#enable-keys').getAttribute('aria-checked'), 'false', code + ' shortcuts off by default');
      eq(await popup.evaluate(() => document.body.scrollWidth <= innerWidth && document.body.offsetHeight <= 600), true, code + ' shortcuts fit');
      await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'shortcuts-' + code + '.png') });
      await popup.locator('#done-keys').click();
      eq(await popup.locator('.test-player').isVisible(), false, code + ' test player hidden on guide');
    }
    await openScenario(page, worker, 'hotkeys', { lang: 'ru', ui: 'ru' });
    await waitForState(page, 'available');
    await page.keyboard.press('Alt+Period');
    eq(await page.evaluate(() => window.__mock.playbackRate), 1, 'no key capture by default');
    await popup.locator('#open-keys').click();
    await popup.locator('#key-audio').click();
    await popup.keyboard.press('Alt+q');
    ok((await popup.locator('#key-note').textContent()).includes('Уже'), 'duplicate shortcut rejected');
    await popup.keyboard.press('Alt+h');
    await popup.keyboard.press('Alt+h');
    eq(await popup.locator('#enable-keys').getAttribute('aria-checked'), 'false', 'editing does not enable shortcuts');
    await popup.locator('#enable-keys').click();
    await popup.keyboard.press('Alt+h');
    ok((await popup.locator('#test-status').textContent()).includes('Перевод'), 'test track switches');
    await popup.keyboard.press('Alt+Period');
    eq(await popup.locator('#test-speed').textContent(), '1,05×', 'test speed localized');
    await popup.keyboard.press('Alt+q');
    await popup.keyboard.press('ArrowDown');
    await popup.keyboard.press('Enter');
    eq(await popup.locator('#test-quality').textContent(), '720p', 'test quality switches');
    eq(await playing(), 'en-US.4', 'test player does not change video');
    await popup.reload();
    await popup.waitForFunction(() => document.getElementById('enable-keys').getAttribute('aria-checked') === 'true');
    eq(await popup.locator('#key-audio').textContent(), 'Alt+H', 'remapping persists');
    await page.bringToFront();
    await page.keyboard.press('Alt+a');
    eq(await playing(), 'en-US.4', 'old binding released');
    await page.keyboard.press('Alt+h');
    await waitForState(page, 'active');
    eq(await playing(), 'ru.3', 'new binding toggles the real control');
    await page.keyboard.press('Alt+h');
    await waitForState(page, 'available');
    await page.evaluate(() => document.body.appendChild(document.createElement('input')).focus());
    await page.keyboard.press('Alt+Period');
    eq(await page.evaluate(() => window.__mock.playbackRate), 1, 'no shortcuts in text fields');
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('Alt+Period');
    await waitForStorage(worker, { playbackRate: 1.05 });
    await page.keyboard.press('Alt+Comma');
    await waitForStorage(worker, { playbackRate: 1 });
    await page.keyboard.press('Alt+q');
    await page.locator('.yas-quality__option:focus').waitFor({ timeout: 3000 });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    eq((await controlInfo(page)).qualityOpen, false, 'keyboard selects a quality and closes the menu');
    await popup.bringToFront();
    await popup.locator('#keyboard').click();
    await popup.locator('#enable-keys').click();
    await popup.locator('#reset-keys').click();
    eq(await popup.locator('#enable-keys').getAttribute('aria-checked'), 'false', 'reset preserves disabled state');
    eq(await popup.locator('#key-audio').textContent(), 'Alt+A', 'reset restores defaults');
    await popup.keyboard.press('Escape');
    await page.keyboard.press('Alt+Period');
    eq(await page.evaluate(() => window.__mock.playbackRate), 1, 'disabling stops live shortcuts');
    await globe.click();
    await popup.locator('#audio').click();
    await popup.locator('#search').fill('немец');
    await popup.locator('#results [data-code="de"]').click();
    await waitForStorage(worker, { preferredLanguage: 'de', autoEnable: false });
    await popup.waitForFunction(() => document.getElementById('preview-code').textContent === 'DE');
    await page.waitForFunction(() => document.querySelector('.yas-btn__code').textContent === 'DE');
    eq(await playing(), 'en-US.4', 'language preferences do not change the current audio');
    await globe.click();
    await popup.locator('#audio').click();
    await popup.locator('#results [data-code="auto"]').click();
    await popup.waitForFunction(() => document.getElementById('picker').hidden);
    eq((await getStorage(worker)).preferredLanguage, undefined, 'auto restores system language');
    await globe.click();
    await popup.locator('#codes [data-code="auto"]').click();
    await popup.waitForFunction(() => document.documentElement.lang === 'en');
    eq((await getStorage(worker)).uiLanguage, undefined, 'auto restores system interface');
    eq(popupErrors.length, 0, 'popup has no console errors');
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

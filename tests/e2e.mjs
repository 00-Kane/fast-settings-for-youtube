#!/usr/bin/env node
/**
 * End-to-end test: load the unpacked Chromium extension, replace YouTube with
 * a local mock player and walk through the English UI scenarios. The mock
 * exposes the same public player methods as YouTube:
 * getAvailableAudioTracks / getAudioTrack / setAudioTrack.
 *
 * Driver: playwright-core or playwright. Set YT_AUDIO_TEST_EXECUTABLE to an
 * existing Chromium binary if needed. Set YT_AUDIO_TEST_EXTENSION to test a
 * built/extracted extension folder (default: repository root).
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

const CUSTOM_TRACKS = [
  // isDefault здесь на дубле, а не на оригинале — воспроизводим поведение
  // реального плеера, из-за которого ломалось определение оригинала.
  { id: 'de.3', name: 'Deutsch', isDefault: true, isAutoDubbed: true },
  { id: 'es-419.4', name: 'Español (Latinoamérica) original', isDefault: false, isAutoDubbed: false },
  { id: 'zh-Hant.3', name: '中文（繁體）', isDefault: false, isAutoDubbed: true },
  { id: 'fr.3', name: 'Français', isDefault: false, isAutoDubbed: true },
];

function attachErrors(page, bucket, prefix) {
  page.on('console', (message) => {
    if (message.type() === 'error') bucket.push(`[${prefix} console.error] ${message.text()}`);
  });
  page.on('pageerror', (error) => bucket.push(`[${prefix} pageerror] ${error.message}`));
}

async function buttonInfo(page) {
  return page.evaluate(() => {
    const control = document.querySelector('#movie_player .yas-control');
    const btn = control ? control.querySelector('.yas-btn') : null;
    const arrow = control ? control.querySelector('.yas-arrow') : null;
    const voice = control ? control.querySelector('.yas-voice') : null;
    if (!control || !btn) return null;
    const style = getComputedStyle(btn);
    const arrowStyle = arrow ? getComputedStyle(arrow) : null;
    const voiceStyle = voice ? getComputedStyle(voice) : null;
    const ringStyle = voice ? getComputedStyle(voice, '::after') : null;
    const wave = btn.querySelector('.yas-btn__wave');
    const waveRect = wave ? wave.getBoundingClientRect() : null;
    const voiceRect = voice ? voice.getBoundingClientRect() : null;
    return {
      state: btn.dataset.yasState || '',
      controlState: control.dataset.yasState || '',
      disabled: btn.disabled,
      label: btn.getAttribute('aria-label') || '',
      title: btn.title || '',
      code: btn.querySelector('.yas-btn__code')?.textContent || '',
      bg: style.backgroundColor,
      color: style.color,
      borderColor: voiceStyle ? voiceStyle.borderTopColor : '',
      borderWidth: voiceStyle ? parseFloat(voiceStyle.borderTopWidth) : 0,
      voiceBg: voiceStyle ? voiceStyle.backgroundColor : '',
      arrowExists: Boolean(arrow),
      arrowExpanded: arrow ? arrow.getAttribute('aria-expanded') : null,
      arrowDisabled: arrow ? arrow.disabled : null,
      arrowLabel: arrow ? arrow.getAttribute('aria-label') || '' : '',
      arrowTitle: arrow ? arrow.title || '' : '',
      arrowBg: arrowStyle ? arrowStyle.backgroundColor : '',
      arrowColor: arrowStyle ? arrowStyle.color : '',
      arrowBorderLeft: arrowStyle ? arrowStyle.borderLeftColor : '',
      ringOpacity: ringStyle ? ringStyle.opacity : '',
      ringAnimation: ringStyle ? ringStyle.animationName : '',
      ringImage: ringStyle ? ringStyle.backgroundImage : '',
      markExists: Boolean(btn.querySelector('.yas-btn__mark, .yas-btn__spinner')),
      buttonChildCount: btn.children.length,
      voiceHeight: voiceRect ? voiceRect.height : 0,
      btnHeight: btn.getBoundingClientRect().height,
      arrowHeight: arrow ? arrow.getBoundingClientRect().height : 0,
      waveWidth: waveRect ? waveRect.width : 0,
      waveHeight: waveRect ? waveRect.height : 0,
      armLabel: control.getAttribute('aria-label') || '',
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

async function waitForButtonColors(page, expected, timeout = 3500) {
  await page.waitForFunction((wanted) => {
    const btn = document.querySelector('#movie_player .yas-control .yas-btn');
    const arrow = document.querySelector('#movie_player .yas-control .yas-arrow');
    const voice = document.querySelector('#movie_player .yas-control .yas-voice');
    if (!btn || !arrow || !voice) return false;
    const btnStyle = getComputedStyle(btn);
    const arrowStyle = getComputedStyle(arrow);
    const voiceStyle = getComputedStyle(voice);
    const ringStyle = getComputedStyle(voice, '::after');
    if (wanted.bg !== undefined && btnStyle.backgroundColor !== wanted.bg) return false;
    if (wanted.color !== undefined && btnStyle.color !== wanted.color) return false;
    if (wanted.arrowBg !== undefined && arrowStyle.backgroundColor !== wanted.arrowBg) return false;
    if (wanted.arrowColor !== undefined && arrowStyle.color !== wanted.arrowColor) return false;
    if (wanted.borderColor !== undefined && voiceStyle.borderTopColor !== wanted.borderColor) return false;
    if (wanted.voiceBg !== undefined && voiceStyle.backgroundColor !== wanted.voiceBg) return false;
    if (wanted.ringOpacity !== undefined && ringStyle.opacity !== wanted.ringOpacity) return false;
    if (wanted.ringAnimation !== undefined && ringStyle.animationName !== wanted.ringAnimation) return false;
    return true;
  }, expected, { timeout });
  return buttonInfo(page);
}

async function currentState(page, expected, timeout = 5000) {
  await page.waitForFunction((wanted) => {
    const el = document.querySelector('#movie_player .yas-btn');
    return Boolean(el && el.dataset.yasState === wanted);
  }, expected, { timeout });
  return buttonInfo(page);
}

async function getActiveId(page) {
  return page.evaluate(() => window.__mock.activeId);
}

async function getSetCalls(page) {
  return page.evaluate(() => window.__mock.setCalls);
}

async function speedInfo(page) {
  return page.evaluate(() => {
    const root = document.querySelector('#movie_player .yas-speed');
    if (!root) return null;
    const compact = root.querySelector('.yas-speed__compact');
    const toggle = root.querySelector('.yas-speed__toggle');
    const rail = root.querySelector('.yas-speed__rail');
    const value = root.querySelector('.yas-speed__value');
    const voice = root.parentElement.querySelector('.yas-btn');
    const minus = root.querySelector('[data-speed-action="minus"]');
    const plus = root.querySelector('[data-speed-action="plus"]');
    const presetEls = Array.from(root.querySelectorAll('.yas-speed__preset'));
    const rectOf = (element) => {
      const rect = element.getBoundingClientRect();
      return {
        left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        width: rect.width, height: rect.height,
      };
    };
    const scaleOf = (element) => {
      const raw = getComputedStyle(element).transform;
      if (!raw || raw === 'none') return 1;
      const match = raw.match(/^matrix\(([^)]+)\)$/);
      if (!match) return 1;
      const parts = match[1].split(',').map(Number);
      return Math.round(Math.hypot(parts[0], parts[1]) * 1000) / 1000;
    };
    const buttonData = (button) => ({
      action: button.dataset.speedAction || '',
      value: button.dataset.speedValue || '',
      text: button.textContent || '',
      pressed: button.getAttribute('aria-pressed') === 'true',
      disabled: button.disabled,
      label: button.getAttribute('aria-label') || '',
      title: button.title || '',
      scale: Math.round(scaleOf(button) * 1000) / 1000,
      fontSize: parseFloat(getComputedStyle(button).fontSize),
      fontFamily: getComputedStyle(button).fontFamily,
      fontWeight: Number(getComputedStyle(button).fontWeight),
      color: getComputedStyle(button).color,
      backgroundColor: getComputedStyle(button).backgroundColor,
      top: button.getBoundingClientRect().top,
    });
    const compactRect = rectOf(compact);
    const toggleRect = rectOf(toggle);
    const railRect = rectOf(rail);
    const voiceRect = rectOf(voice);
    const style = getComputedStyle(rail);
    const compactStyle = getComputedStyle(compact);
    const controlsId = toggle.getAttribute('aria-controls') || '';
    const presetButtons = presetEls
      .slice()
      .sort((a, b) => Number(a.dataset.speedValue) - Number(b.dataset.speedValue));
    return {
      exists: true,
      text: value ? value.textContent : '',
      open: root.dataset.open === 'true',
      modified: root.dataset.modified === 'true',
      expanded: toggle.getAttribute('aria-expanded') === 'true',
      toggleLabel: toggle.getAttribute('aria-label') || '',
      toggleTitle: toggle.title || '',
      controlsId,
      railIdMatches: Boolean(controlsId && document.getElementById(controlsId) === rail),
      railLabel: rail.getAttribute('aria-label') || '',
      railVisibility: style.visibility,
      railOpacity: style.opacity,
      railPointerEvents: style.pointerEvents,
      railWidth: Math.round(railRect.width),
      railHeight: Math.round(railRect.height),
      railLayoutWidth: rail.offsetWidth,
      railLayoutHeight: rail.offsetHeight,
      railAboveToggle: railRect.bottom < toggleRect.top,
      railCenteredOverToggle: Math.abs((railRect.left + railRect.right) / 2 - (toggleRect.left + toggleRect.right) / 2) <= 1,
      toggleValueFontSize: Math.round(parseFloat(getComputedStyle(value).fontSize) * 100) / 100,
      toggleValueColor: getComputedStyle(value).color,
      toggleValueFontWeight: Number(getComputedStyle(value).fontWeight),
      toggleValueFontFamily: getComputedStyle(value).fontFamily,
      toggleBackground: getComputedStyle(toggle).backgroundColor,
      compactBackground: compactStyle.backgroundColor,
      compactBorderColor: compactStyle.borderTopColor,
      compactBorderWidth: parseFloat(compactStyle.borderTopWidth),
      compactShadow: compactStyle.boxShadow,
      presetFontSize: Math.round(parseFloat(getComputedStyle(presetEls[0]).fontSize) * 100) / 100,
      toggleColor: getComputedStyle(toggle).color,
      railPresetOrder: presetEls.map((button) => button.textContent || ''),
      compactOrder: Array.from(compact.children).map((child) => {
        if (child === toggle) return 'toggle';
        if (child === minus) return 'minus';
        if (child === plus) return 'plus';
        return 'other';
      }),
      compactRect,
      toggleRect,
      railRect,
      voiceRect,
      isFirstInGroup: root.parentElement.firstElementChild === root,
      staysAnchored: Math.abs(railRect.right - toggleRect.right) <= 1,
      extendsLeft: railRect.left < toggleRect.left - 1,
      clearsVoice: Math.max(railRect.right, compactRect.right) <= voiceRect.left + 0.5,
      buttons: [minus, ...presetButtons, plus].map(buttonData),
    };
  });
}

async function waitForSpeedOpen(page, timeout = 2500) {
  await page.waitForFunction(() => {
    const root = document.querySelector('#movie_player .yas-speed');
    const rail = root && root.querySelector('.yas-speed__rail');
    if (!root || !rail || root.dataset.open !== 'true') return false;
    const style = getComputedStyle(rail);
    const rect = rail.getBoundingClientRect();
    const valueSize = parseFloat(getComputedStyle(root.querySelector('.yas-speed__value')).fontSize);
    return style.visibility === 'visible' && parseFloat(style.opacity) > 0.999
      && rect.width >= 95.95 && rail.offsetWidth === 96 && style.pointerEvents === 'auto' && valueSize >= 15.99;
  }, null, { timeout });
  return speedInfo(page);
}

async function waitForSpeedClosed(page, timeout = 2500) {
  await page.waitForFunction(() => {
    const root = document.querySelector('#movie_player .yas-speed');
    const rail = root && root.querySelector('.yas-speed__rail');
    if (!root || !rail || root.dataset.open !== 'false') return false;
    const style = getComputedStyle(rail);
    return style.visibility === 'hidden';
  }, null, { timeout });
  return speedInfo(page);
}

async function centerOf(locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Control has no bounding box');
  return [box.x + box.width / 2, box.y + box.height / 2];
}

async function getCounters(page) {
  return page.evaluate(() => ({ player: window.__playerClicks || 0, controls: window.__controlClicks || 0 }));
}

async function getStorage(worker) {
  return worker.evaluate(async () => chrome.storage.local.get(['preferredLanguage', 'autoEnable', 'showFlags', 'uiLanguage', 'playbackRate']));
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

async function openScenario(page, worker, videoId, { lang, auto, speed }) {
  await worker.evaluate(async ({ language, autoEnable, playbackRate }) => {
    await chrome.storage.local.set({ preferredLanguage: language, autoEnable, showFlags: true, uiLanguage: 'en' });
    if (typeof playbackRate === 'number') await chrome.storage.local.set({ playbackRate });
    else await chrome.storage.local.remove('playbackRate');
  }, { language: lang, autoEnable: auto, playbackRate: speed });
  await page.goto('https://www.youtube.com/watch?v=' + encodeURIComponent(videoId), { waitUntil: 'load' });
  await page.waitForSelector('#movie_player .ytp-right-controls-left .yas-control .yas-btn', { timeout: 8000 });
}

async function waitForFlags(page, selector) {
  await page.waitForFunction((query) => {
    const images = Array.from(document.querySelectorAll(query));
    return images.length > 0 && images.every((img) => img.complete && img.naturalWidth > 0);
  }, selector, { timeout: 4000 });
}

async function panelInfo(page) {
  return page.evaluate(() => {
    const panel = document.querySelector('#movie_player .yas-panel');
    if (!panel) return null;
    const panelRect = panel.getBoundingClientRect();
    const controlRect = document.querySelector('#movie_player .yas-control').getBoundingClientRect();
    const gear = panel.querySelector('.yas-panel__gear');
    const head = panel.querySelector('.yas-panel__head');
    const input = panel.querySelector('.yas-setting--autoplay .yas-switch__input') || panel.querySelector('.yas-switch__input');
    const flagsInput = panel.querySelector('.yas-setting--flags .yas-switch__input');
    const list = panel.querySelector('.yas-langs');
    const divider = panel.querySelector('.yas-langs__divider');
    const dividerStyle = divider ? getComputedStyle(divider) : null;
    const rows = Array.from(panel.querySelectorAll('.yas-lang')).map((btn) => {
      const flag = btn.querySelector('.yas-lang__flag');
      const badge = btn.querySelector('.yas-lang__code');
      const name = btn.querySelector('.yas-lang__name');
      const check = btn.querySelector('.yas-lang__check');
      return {
        code: btn.dataset.code || '',
        trackId: btn.dataset.trackId || '',
        original: btn.dataset.original === 'true',
        name: name ? name.textContent : '',
        checked: btn.getAttribute('aria-checked') === 'true',
        tag: btn.querySelector('.yas-lang__tag')?.textContent || '',
        flagKey: flag ? flag.dataset.flag : '',
        flagLoaded: Boolean(flag && flag.complete && flag.naturalWidth > 0),
        flagIsImg: Boolean(flag && flag.tagName === 'IMG'),
        flagBeforeName: Boolean(flag && name && (flag.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING)),
        hasCheck: Boolean(check && check.querySelector('svg')),
        glyphCount: btn.querySelectorAll('img.yas-lang__flag').length,
        hasFlag: Boolean(flag),
        badgeText: badge ? badge.textContent : '',
        badgeIsSpan: Boolean(badge && badge.tagName === 'SPAN'),
        badgeBeforeName: Boolean(badge && name && (badge.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING)),
      };
    });
    const sequence = list ? Array.from(list.children).map((child) => {
      if (child.matches('.yas-lang')) return `row:${child.dataset.trackId}`;
      if (child.matches('.yas-langs__divider')) return 'divider';
      return `other:${child.className}`;
    }) : [];
    return {
      view: panel.dataset.view || '',
      title: panel.querySelector('.yas-panel__title')?.textContent || '',
      eyebrow: panel.querySelector('.yas-panel__eyebrow')?.textContent || '',
      gearExists: Boolean(gear),
      gearExpanded: gear ? gear.getAttribute('aria-expanded') : null,
      gearInHead: Boolean(gear && head && head.contains(gear)),
      firstChildIsHead: panel.firstElementChild === head,
      arrowExpanded: document.querySelector('#movie_player .yas-arrow')?.getAttribute('aria-expanded') || null,
      insidePlayer: Boolean(panel.parentElement && panel.parentElement.id === 'movie_player'),
      aboveControls: Math.round(panelRect.bottom) <= Math.round(controlRect.top) + 1,
      panelWidth: Math.round(panelRect.width),
      rows,
      sequence,
      dividerVisible: Boolean(divider && dividerStyle.height === '1px' && dividerStyle.backgroundImage !== 'none'),
      emptyText: panel.querySelector('.yas-langs__empty')?.textContent || '',
      switchChecked: input ? input.checked : null,
      settingState: panel.querySelector('.yas-setting__state--autoplay')?.textContent || '',
      settingTitle: panel.querySelector('.yas-setting--autoplay .yas-setting__title')?.textContent || '',
      settingSub: panel.querySelector('.yas-setting--autoplay .yas-setting__sub')?.textContent || '',
      flagsSwitchChecked: flagsInput ? flagsInput.checked : null,
      flagsSettingState: panel.querySelector('.yas-setting__state--flags')?.textContent || '',
      flagsSettingTitle: panel.querySelector('.yas-setting--flags .yas-setting__title')?.textContent || '',
      flagsSettingSub: panel.querySelector('.yas-setting--flags .yas-setting__sub')?.textContent || '',
      settingCardCount: panel.querySelectorAll('.yas-setting').length,
      gearLabel: gear ? gear.getAttribute('aria-label') || '' : '',
      gearTitle: gear ? gear.title || '' : '',
      backExists: Boolean(panel.querySelector('.yas-panel__back')),
      uiTrigger: (() => {
        const trigger = panel.querySelector('.yas-ui-picker__trigger');
        return trigger ? {
          value: trigger.querySelector('.yas-ui-picker__value')?.textContent || '',
          ariaLabel: trigger.getAttribute('aria-label') || '',
          expanded: trigger.getAttribute('aria-expanded') === 'true',
          hasPopup: trigger.getAttribute('aria-haspopup') || '',
          title: trigger.querySelector('.yas-setting__title')?.textContent || '',
          sub: trigger.querySelector('.yas-setting__sub')?.textContent || '',
          hasChevron: Boolean(trigger.querySelector(':scope > .yas-ui-picker__current > svg')),
        } : null;
      })(),
      uiMenuHidden: panel.querySelector('.yas-ui-picker__menu')?.hidden ?? null,
      uiGroupLabel: panel.querySelector('.yas-ui-picker__menu')?.getAttribute('aria-label') || '',
      uiOptions: Array.from(panel.querySelectorAll('.yas-ui-picker__option')).map((option) => ({
        code: option.dataset.uiLang || '',
        text: option.querySelector('.yas-ui-picker__name')?.textContent || '',
        selected: option.getAttribute('aria-selected') === 'true',
        hasCheck: Boolean(option.querySelector('.yas-ui-picker__check svg')),
        lang: option.lang || '',
        dir: option.dir || '',
      })),
      uiOptionsInView: (() => {
        const options = Array.from(panel.querySelectorAll('.yas-ui-picker__option'));
        return options.length === 7 && options.every((option) => {
          const rect = option.getBoundingClientRect();
          return rect.top >= panelRect.top - 1 && rect.bottom <= panelRect.bottom + 1
            && rect.left >= panelRect.left - 1 && rect.right <= panelRect.right + 1;
        });
      })(),
      panelLang: panel.lang || '',
      panelDir: panel.dir || '',
      panelBottom: Math.round(panelRect.bottom),
      uiSettingTitle: panel.querySelector('.yas-setting--interface .yas-setting__title')?.textContent || '',
      uiSettingSub: panel.querySelector('.yas-setting--interface .yas-setting__sub')?.textContent || '',
      note: panel.querySelector('.yas-panel__note')?.textContent || '',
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

async function waitForToast(page, expected, timeout = 3500) {
  await page.waitForFunction((wanted) => {
    const toast = document.querySelector('.yas-toast');
    return Boolean(toast && toast.classList.contains('yas-toast--visible') && toast.textContent === wanted);
  }, expected, { timeout });
}

async function openPopup(context, extensionId, targetTab, errorBucket) {
  const popup = await context.newPage();
  attachErrors(popup, errorBucket, 'popup');
  await popup.setViewportSize({ width: 380, height: 650 });
  await popup.addInitScript((tab) => {
    // In a normal popup tab chrome.tabs.query returns the popup itself. Replace
    // only tabs.query; tabs.sendMessage still talks to the real YouTube tab.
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
  return popup.evaluate(() => {
    const button = document.querySelector('#languageButton');
    const menu = document.querySelector('#languageMenu');
    const selectedFlag = document.querySelector('#selectedFlag');
    return {
      htmlLang: document.documentElement.lang,
      htmlDir: document.documentElement.dir,
      flagsMode: document.documentElement.dataset.flags || '',
      pageTitle: document.title,
      title: document.querySelector('#statusTitle')?.textContent || '',
      text: document.querySelector('#statusText')?.textContent || '',
      cardStatus: document.querySelector('#statusCard')?.dataset.status || '',
      chip: document.querySelector('#statusChip')?.textContent || '',
      code: document.querySelector('#statusCode')?.textContent || '',
      languageValue: document.querySelector('#languageValue')?.textContent || '',
      selectedCode: document.querySelector('#selectedCode')?.textContent || '',
      selectedFlagKey: selectedFlag ? selectedFlag.dataset.flag || '' : '',
      selectedFlagLoaded: Boolean(selectedFlag && selectedFlag.complete && selectedFlag.naturalWidth > 0),
      selectedFlagVisible: Boolean(selectedFlag && getComputedStyle(selectedFlag).display !== 'none'),
      buttonDisabled: button ? button.disabled : null,
      menuHidden: menu ? menu.hidden : null,
      menuExpanded: button ? button.getAttribute('aria-expanded') : null,
      labelText: document.querySelector('#languageLabel')?.textContent || '',
      hint: document.querySelector('.language-panel .panel__hint')?.textContent || '',
      autoNote: document.querySelector('#autoNote')?.textContent || '',
      preview: document.querySelector('#buttonPreview')?.dataset.state || '',
      count: document.querySelector('#trackCount')?.textContent || '',
      tracks: Array.from(document.querySelectorAll('.track')).map((li) => {
        const flag = li.querySelector('.track__flag');
        const codeEl = li.querySelector('.track__code');
        const name = li.querySelector('.track__name');
        return {
          code: li.dataset.code || '',
          trackId: li.dataset.trackId || '',
          original: li.dataset.original === 'true',
          target: li.dataset.target === 'true',
          active: li.dataset.active === 'true',
          name: name ? name.textContent : '',
          badge: li.querySelector('.track__badge')?.textContent || '',
          flagKey: flag ? flag.dataset.flag || '' : '',
          flagLoaded: Boolean(flag && flag.complete && flag.naturalWidth > 0),
          flagBeforeName: Boolean(flag && name && (flag.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING)),
          flagVisible: Boolean(flag && getComputedStyle(flag).display !== 'none'),
          codeText: codeEl ? codeEl.textContent : '',
          codeVisible: Boolean(codeEl && getComputedStyle(codeEl).display !== 'none'),
        };
      }),
      options: Array.from(document.querySelectorAll('#languageMenu .lang-option')).map((option) => {
        const flag = option.querySelector('img.flag');
        const codeEl = option.querySelector('.lang-option__code');
        const name = option.querySelector('.lang-option__name');
        return {
          code: option.dataset.code || '',
          name: name ? name.textContent : '',
          flagKey: flag ? flag.dataset.flag || '' : '',
          flagLoaded: Boolean(flag && flag.complete && flag.naturalWidth > 0),
          flagBeforeName: Boolean(flag && name && (flag.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING)),
          flagVisible: Boolean(flag && getComputedStyle(flag).display !== 'none'),
          codeText: codeEl ? codeEl.textContent : '',
          codeVisible: Boolean(codeEl && getComputedStyle(codeEl).display !== 'none'),
          selected: option.getAttribute('aria-selected') === 'true',
          checkVisible: getComputedStyle(option.querySelector('.lang-option__check')).visibility === 'visible',
        };
      }),
      bodyWidth: Math.round(document.body.getBoundingClientRect().width),
      bodyHeight: Math.round(document.body.getBoundingClientRect().height),
      footerText: document.querySelector('.footer p')?.textContent || '',
      scopeText: document.querySelector('.console__eyebrow span:last-child')?.textContent || '',
      readoutCaption: document.querySelector('.readout__caption')?.textContent || '',
      previewLabel: document.querySelector('.console__foot-label')?.textContent || '',
      tracksTitle: document.querySelector('#tracksLabel')?.textContent || '',
      uiSwitchAria: document.querySelector('#uiLanguageSelect')?.getAttribute('aria-label') || '',
      uiSelect: (() => {
        const select = document.querySelector('#uiLanguageSelect');
        return select ? {
          value: select.value,
          title: select.title,
          ariaLabel: select.getAttribute('aria-label') || '',
          visible: getComputedStyle(select).display !== 'none',
          options: Array.from(select.options).map((option) => ({
            code: option.value,
            text: option.textContent,
            lang: option.lang || '',
          })),
        } : null;
      })(),
      menuGroupLabels: Array.from(document.querySelectorAll('#languageMenu .language-menu__label')).map((label) => label.textContent || ''),
      stubError: window.__stubError || null,
    };
  });
}

async function selectPopupLanguage(popup, code) {
  if (await popup.locator('#languageMenu').isHidden()) {
    await popup.locator('#languageButton').click();
  }
  await popup.locator('#languageMenu').waitFor({ state: 'visible', timeout: 2000 });
  await popup.locator(`#languageMenu .lang-option[data-code="${code}"]`).click();
  await popup.locator('#languageMenu').waitFor({ state: 'hidden', timeout: 2000 });
}

async function waitPopupState(popup, title, code, timeout = 6000) {
  await popup.waitForFunction(({ wantedTitle, wantedCode }) => {
    const titleEl = document.querySelector('#statusTitle');
    const codeEl = document.querySelector('#statusCode');
    return Boolean(titleEl && titleEl.textContent === wantedTitle && codeEl && codeEl.textContent === wantedCode);
  }, { wantedTitle: title, wantedCode: code }, { timeout });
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
  let failure = null;

  try {
    console.log('Launching Chromium with the unpacked extension…');
    const launchOptions = {
      headless: true,
      viewport: { width: 1280, height: 880 },
      locale: 'en-US',
      args: [
        `--disable-extensions-except=${root}`,
        `--load-extension=${root}`,
        '--no-first-run',
        '--disable-default-apps',
        '--lang=en-US',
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
    console.log(`  Extension loaded: ${extensionId}`);

    page = context.pages()[0] || await context.newPage();
    attachErrors(page, pageErrors, 'main');
    await page.setViewportSize({ width: 1280, height: 880 });

    console.log('\n1. Placement, white-outlined off button, and per-video accordion with native names and flags');
    await openScenario(page, worker, 'initial', { lang: 'ru', auto: false });
    await waitForButtonState(page, 'available');
    let info = await waitForButtonColors(page, {
      bg: 'rgba(0, 0, 0, 0)', color: 'rgb(255, 255, 255)',
      arrowBg: 'rgba(0, 0, 0, 0)', arrowColor: 'rgb(255, 255, 255)',
      borderColor: 'rgb(255, 255, 255)', voiceBg: 'rgba(0, 0, 0, 0)', ringOpacity: '0',
    });
    ok(info.connected, 'the control group is mounted in the player');
    eq(info.controlState, 'available', 'the group is in the available visual state');
    eq(info.code, 'RU', 'the button shows the preferred translation code RU');
    eq(info.disabled, false, 'the preferred translation exists, so the toggle is enabled');
    eq(info.label, 'Turn on translation — Russian', 'the tooltip is English and names the target language');
    eq(info.title, info.label, 'title and aria-label match');
    eq(info.bg, 'rgba(0, 0, 0, 0)', 'the off/available button has a transparent background');
    eq(info.color, 'rgb(255, 255, 255)', 'the outlined button uses white icons and text');
    eq(info.borderColor, 'rgb(255, 255, 255)', 'the off/available capsule has a white outline');
    eq(info.borderWidth, 1, 'the voice capsule keeps a crisp thin outline at this display scale');
    eq(info.voiceBg, 'rgba(0, 0, 0, 0)', 'the voice capsule has no fill behind the outline');
    eq(info.arrowBg, 'rgba(0, 0, 0, 0)', 'the arrow section is transparent too');
    eq(info.arrowColor, 'rgb(255, 255, 255)', 'the arrow glyph is white');
    eq(info.ringOpacity, '0', 'the loading ring is hidden while the control is idle');
    eq(info.markExists, false, 'the old spinner/status slot is absent from the translation button');
    eq(info.buttonChildCount, 2, 'the button contains only the sound-wave icon and the language code');
    eq(info.waveWidth, 14, 'the sound-wave icon occupies the same 14 px optical width as the speed number');
    ok(Math.abs(info.voiceHeight - 28) < 0.01, `the outlined voice capsule is 28 px high like the speed capsule (${info.voiceHeight})`);
    ok(info.arrowExists, 'the accordion arrow is a separate button next to the toggle');
    eq(info.arrowDisabled, false, 'the arrow is enabled');
    eq(info.arrowExpanded, 'false', 'the accordion starts closed');
    eq(info.arrowLabel, 'Choose audio track and settings', 'the arrow has an English accessible label');
    const placement = await page.evaluate(() => {
      const player = document.querySelector('#movie_player');
      const control = player.querySelector('.ytp-right-controls-left .yas-control');
      const auto = player.querySelector('.ytp-autonav-toggle');
      const cr = control.getBoundingClientRect();
      const ar = auto.getBoundingClientRect();
      return {
        isFirstChild: control.parentElement.firstElementChild === control,
        beforeAutonav: Boolean(control.compareDocumentPosition(auto) & Node.DOCUMENT_POSITION_FOLLOWING),
        rightOfControl: Math.round(cr.right),
        leftOfAutonav: Math.round(ar.left),
        inLeftControls: Boolean(player.querySelector('.ytp-right-controls-left .yas-control')),
      };
    });
    ok(placement.inLeftControls, 'the group is inside .ytp-right-controls-left');
    ok(placement.isFirstChild, 'the group is the first element of the left right-controls section');
    ok(placement.beforeAutonav, 'in the DOM the button is before the Autoplay toggle');
    ok(placement.rightOfControl <= placement.leftOfAutonav, 'visually the group sits left of Autoplay');
    eq(await getActiveId(page), 'en-US.4', 'with autoplay off the original track is playing');
    sameJson(await getSetCalls(page), [], 'before any click no setAudioTrack call was made');
    sameJson(
      await page.evaluate(() => window.__mock.specs.filter((spec) => spec.isDefault).map((spec) => spec.id)),
      ['ru.3'],
      'regression fixture: YouTube-style isDefault sits on the Russian dub, not on the original track'
    );
    await delay(220);
    await page.screenshot({ path: path.join(artifactsDir, 'player-available.png'), fullPage: true });

    await openAccordion(page);
    await waitForFlags(page, '#movie_player .yas-panel .yas-lang__flag');
    let panel = await panelInfo(page);
    eq(panel.view, 'languages', 'the arrow opens the languages view');
    eq(panel.title, 'Audio tracks', 'the accordion title is Audio tracks');
    eq(panel.eyebrow, 'This video', 'the eyebrow identifies this video');
    ok(panel.firstChildIsHead, 'the head with the gear is the first row of the accordion');
    ok(panel.gearExists && panel.gearInHead, 'the settings gear is in the top head');
    eq(panel.gearExpanded, 'false', 'the gear is not expanded in the languages view');
    eq(panel.arrowExpanded, 'true', 'the arrow reports the accordion as expanded');
    ok(panel.insidePlayer, 'the accordion is part of the player');
    ok(panel.aboveControls, 'the accordion sits above the control bar');
    ok(panel.panelWidth <= 304 && panel.panelWidth >= 250, 'the accordion width fits the player');
    eq(panel.emptyText, '', 'no empty-state message is shown when tracks exist');
    eq(panel.dividerVisible, true, 'a visible divider separates original from all other languages');
    sameJson(
      panel.sequence,
      ['row:en-US.4', 'divider', 'row:ru.3', 'row:de.3', 'row:fr.3', 'row:es.3', 'row:ja.3', 'row:ko.3', 'row:zh-Hans.2'],
      'the list is original first, then a divider, then every other player track in player order'
    );
    eq(panel.rows.length, 8, 'exactly the 8 tracks returned by the player are listed');
    eq(panel.rows.length, (await page.evaluate(() => window.__mock.specs.length)), 'the accordion count equals the player track count');
    const labels = ['English (United States)', 'Русский', 'Deutsch', 'Français', 'Español', '日本語', '한국어', '简体中文'];
    sameJson(panel.rows.map((row) => row.name), labels, 'language names are native endonyms, not English translations');
    sameJson(panel.rows.map((row) => row.flagKey), ['us', 'ru', 'de', 'fr', 'es', 'jp', 'kr', 'cn'], 'each row has the flag of the language/region');
    ok(panel.rows.every((row) => row.flagIsImg && row.flagLoaded && row.flagBeforeName), 'every flag is a loaded image immediately to the left of the language name');
    ok(panel.rows.every((row) => row.glyphCount === 1), 'each row has exactly one flag icon');
    eq(panel.rows[0].original, true, 'the first row is marked as original');
    eq(panel.rows[0].tag, 'Original', 'the original row has an Original tag');
    eq(panel.rows[0].checked, true, 'while the original is playing, the original row is checked');
    eq(panel.rows[0].hasCheck, true, 'the checked original row shows a check icon');
    eq(panel.rows[1].name, 'Русский', 'Russian is shown natively as Русский');
    eq(panel.rows[1].tag, '', 'translation rows have no Original tag');
    eq(panel.rows[1].checked, false, 'the preferred Russian translation is not marked as playing while original is on');
    eq(panel.rows[7].name, '简体中文', 'Simplified Chinese is shown natively as 简体中文');
    eq(panel.rows.filter((row) => row.checked).length, 1, 'exactly the playing track is checked');
    eq(panel.rows.filter((row) => row.hasCheck).length, 1, 'exactly one row shows a check');
    ok(!panel.rows.some((row) => ['nl', 'ar', 'hi'].includes(row.code)), 'catalog-only languages are not injected into the video list');
    eq((await getCounters(page)).controls, 0, 'clicking the arrow did not trigger native player controls');
    eq((await getCounters(page)).player, 0, 'clicking the arrow did not bubble to the player');
    await delay(220);
    await page.screenshot({ path: path.join(artifactsDir, 'panel-languages.png'), fullPage: true });
    await page.keyboard.press('Escape');
    await waitPanelClosed(page);
    eq((await buttonInfo(page)).arrowExpanded, 'false', 'Escape closes the accordion');
    ok(true, 'the player button stays in place after closing the accordion');

    console.log('\n2. Clicking the active button again turns translation off and restores original audio');
    await page.locator('#movie_player .yas-btn').click();
    await waitForButtonState(page, 'active');
    await waitForButtonColors(page, {
      bg: 'rgba(0, 0, 0, 0)', color: 'rgb(255, 255, 255)',
      arrowBg: 'rgba(0, 0, 0, 0)', arrowColor: 'rgb(255, 255, 255)',
      borderColor: 'rgb(255, 0, 51)', voiceBg: 'rgba(0, 0, 0, 0)',
    });
    info = await buttonInfo(page);
    eq(info.disabled, false, 'the active toggle stays clickable');
    eq(info.label, 'Turn off translation and return to original audio', 'the active tooltip is English and explains turning off');
    eq(await getActiveId(page), 'ru.3', 'a click switched the player to the Russian track');
    sameJson(await getSetCalls(page), ['ru.3'], 'setAudioTrack was called once with the Russian track');
    eq(info.bg, 'rgba(0, 0, 0, 0)', 'the active button keeps a transparent background');
    eq(info.color, 'rgb(255, 255, 255)', 'the active button text and icons remain white');
    eq(info.borderColor, 'rgb(255, 0, 51)', 'the active capsule outline becomes YouTube logo red #FF0033');
    eq(info.voiceBg, 'rgba(0, 0, 0, 0)', 'the active red outline still has no filled background');
    eq(info.arrowBg, 'rgba(0, 0, 0, 0)', 'the active arrow section stays transparent');
    eq(info.arrowColor, 'rgb(255, 255, 255)', 'the active arrow glyph stays white');
    await waitForToast(page, 'Translation on: Russian');
    ok(true, 'an English confirmation Translation on: Russian is shown');
    let storage = await waitForStorage(worker, { preferredLanguage: 'ru', autoEnable: true });
    eq(storage.autoEnable, true, 'turning translation on remembers autoplay for future videos');
    await delay(220);
    await page.screenshot({ path: path.join(artifactsDir, 'player-active.png'), fullPage: true });

    await page.locator('#movie_player .yas-btn').click();
    await waitForButtonState(page, 'available');
    await waitForToast(page, 'Original audio restored: English (United States)');
    ok(true, 'an English confirmation Original audio restored is shown');
    eq(await getActiveId(page), 'en-US.4', 'the second click returned the sound to the original track');
    sameJson(await getSetCalls(page), ['ru.3', 'en-US.4'], 'the second call passed the original track id en-US.4');
    storage = await waitForStorage(worker, { preferredLanguage: 'ru', autoEnable: false });
    eq(storage.autoEnable, false, 'turning translation off remembers the off state for future videos');
    eq(storage.preferredLanguage, 'ru', 'the preferred translation stays Russian for a later toggle-on');
    await page.mouse.move(510, 70);
    info = await waitForButtonColors(page, {
      bg: 'rgba(0, 0, 0, 0)', color: 'rgb(255, 255, 255)',
      arrowBg: 'rgba(0, 0, 0, 0)', borderColor: 'rgb(255, 255, 255)',
    });
    eq(info.state, 'available', 'after turning off the button is available again');
    eq(info.code, 'RU', 'the white button still points at the preferred Russian translation');
    eq(info.label, 'Turn on translation — Russian', 'the tooltip invites turning translation on again');
    eq(info.bg, 'rgba(0, 0, 0, 0)', 'after turning off the button is transparent again');
    eq(info.color, 'rgb(255, 255, 255)', 'after turning off the icons and text are white');
    eq(info.borderColor, 'rgb(255, 255, 255)', 'after turning off the outline is white again');
    eq((await getCounters(page)).player, 0, 'main button clicks never bubbled to the player');
    await openAccordion(page);
    panel = await panelInfo(page);
    eq(panel.rows[0].checked, true, 'after turning translation off, the original row is checked again');
    eq(panel.rows[0].hasCheck, true, 'the check is visibly back on the original row');
    eq(panel.rows[1].checked, false, 'the Russian translation row is no longer marked as playing');
    eq(panel.sequence[0], 'row:en-US.4', 'original remains at the very top after turning off');
    eq(panel.rows.filter((row) => row.checked).length, 1, 'only original is checked after off');
    await page.locator('#movie_player .yas-arrow').click();
    await waitPanelClosed(page);

    console.log('\n3. Autoplay persists across videos and new tabs; a manual native switch is not fought');
    await openScenario(page, worker, 'persist', { lang: 'ru', auto: false });
    await waitForButtonState(page, 'available');
    await page.locator('#movie_player .yas-btn').click();
    await waitForButtonState(page, 'active');
    await waitForStorage(worker, { autoEnable: true });
    await page.evaluate(() => window.__mock.navigate('clip-two', window.__mock.DEFAULT_TRACKS, 'en-US.4'));
    await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'ru.3');
    eq(await page.evaluate(() => window.__mock.videoId), 'clip-two', 'an SPA navigation to another video happened');
    eq(await getActiveId(page), 'ru.3', 'the next video auto-switched to the Russian translation');
    sameJson(await getSetCalls(page), ['ru.3'], 'the auto switch called setAudioTrack once with Russian');
    eq((await buttonInfo(page)).code, 'RU', 'the button starts active with code RU on the next video');
    eq((await getCounters(page)).player, 0, 'the mock player received no synthetic clicks');

    const newTab = await context.newPage();
    attachErrors(newTab, newTabErrors, 'new tab');
    await newTab.setViewportSize({ width: 1280, height: 880 });
    await newTab.goto('https://www.youtube.com/watch?v=brand-new-tab', { waitUntil: 'load' });
    let newInfo = await waitForButtonState(newTab, 'active');
    await newTab.waitForFunction(() => window.__mock.activeId === 'ru.3');
    eq(newInfo.code, 'RU', 'a brand-new tab opens with the active RU button');
    eq(await getActiveId(newTab), 'ru.3', 'a brand-new tab automatically plays the Russian translation');
    sameJson(await getSetCalls(newTab), ['ru.3'], 'the new tab called setAudioTrack once with Russian');
    await newTab.close();
    await page.bringToFront();

    await page.evaluate(() => window.__mock.setActive('en-US.4'));
    await waitForButtonState(page, 'available');
    await delay(950);
    eq(await getActiveId(page), 'en-US.4', 'a manual native switch to original is not overwritten by background autoplay');
    eq((await buttonInfo(page)).label, 'Turn on translation — Russian', 'the button reflects the manual switch with an on-invitation');

    console.log('\n4. Picking a translation row enables it; picking the original row returns audio to original');
    await openScenario(page, worker, 'pick-track', { lang: 'ru', auto: false });
    await waitForButtonState(page, 'available');
    await openAccordion(page);
    await waitForFlags(page, '#movie_player .yas-panel .yas-lang__flag');
    panel = await panelInfo(page);
    eq(panel.rows[0].checked, true, 'before picking a translation, original is checked');
    await page.locator('#movie_player .yas-lang[data-track-id="de.3"]').click();
    await waitPanelClosed(page);
    await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'de.3');
    info = await buttonInfo(page);
    eq(info.code, 'DE', 'the active button now shows DE');
    eq(info.label, 'Turn off translation and return to original audio', 'the active tooltip still promises return to original');
    eq(await getActiveId(page), 'de.3', 'clicking a translation row switched immediately to the German track');
    sameJson(await getSetCalls(page), ['de.3'], 'picking Deutsch used setAudioTrack with de.3');
    storage = await waitForStorage(worker, { preferredLanguage: 'de', autoEnable: true });
    eq(storage.preferredLanguage, 'de', 'picking a track saves its native language code as the new preference');
    eq(storage.autoEnable, true, 'picking a translated track turns autoplay on');
    await waitForToast(page, 'Translation on: German');
    ok(true, 'the English toast names the newly chosen language');

    await openAccordion(page);
    panel = await panelInfo(page);
    eq(panel.rows[2].checked, true, 'with German playing, the Deutsch row is checked');
    eq(panel.rows[0].checked, false, 'the original row is unchecked while German plays');
    eq(panel.rows[1].checked, false, 'the Russian row is unchecked while German plays');
    eq(panel.rows.filter((row) => row.checked).length, 1, 'only the German translation is checked');
    eq(panel.rows[0].tag, 'Original', 'the original row still sits at the top with its tag');
    await page.locator('#movie_player .yas-lang[data-original="true"]').click();
    await waitPanelClosed(page);
    await waitForButtonState(page, 'available');
    await waitForToast(page, 'Original audio restored: English (United States)');
    ok(true, 'picking the original row shows the original-restored confirmation');
    eq(await getActiveId(page), 'en-US.4', 'clicking the original row returned to the original audio track');
    sameJson(await getSetCalls(page), ['de.3', 'en-US.4'], 'the original row used setAudioTrack with en-US.4');
    storage = await waitForStorage(worker, { preferredLanguage: 'de', autoEnable: false });
    eq(storage.preferredLanguage, 'de', 'picking original keeps German as the translation to turn on later');
    eq(storage.autoEnable, false, 'picking original turns autoplay off');
    await page.mouse.move(500, 70);
    info = await waitForButtonColors(page, {
      bg: 'rgba(0, 0, 0, 0)', color: 'rgb(255, 255, 255)', borderColor: 'rgb(255, 255, 255)',
    });
    eq(info.state, 'available', 'after choosing original the outlined button is available for German');
    eq(info.code, 'DE', 'the white button still shows preferred code DE');
    await openAccordion(page);
    panel = await panelInfo(page);
    eq(panel.rows[0].checked, true, 'reopening the accordion shows original checked again');
    eq(panel.rows[2].checked, false, 'Deutsch is no longer checked after choosing original');
    await page.locator('#movie_player .yas-arrow').click();
    await waitPanelClosed(page);

    console.log('\n5. A different video exposes exactly its own YouTube tracks, original first, native script and flags');
    await openScenario(page, worker, 'custom-tracks', { lang: 'ru', auto: false });
    await waitForButtonState(page, 'available');
    await page.evaluate((tracks) => window.__mock.navigate('custom-tracks', tracks, 'es-419.4'), CUSTOM_TRACKS);
    info = await waitForButtonState(page, 'unavailable');
    eq(info.code, 'RU', 'preferred Russian is kept as the unavailable target code RU');
    eq(info.disabled, true, 'a video without Russian is locked on the main toggle');
    eq(info.label, "Russian translation isn't available for this video", 'the unavailable tooltip is English');
    eq(info.arrowDisabled, false, 'the arrow stays clickable even when the preferred translation is unavailable');
    await delay(260);
    await page.screenshot({ path: path.join(artifactsDir, 'player-unavailable.png'), fullPage: true });
    await openAccordion(page);
    await waitForFlags(page, '#movie_player .yas-panel .yas-lang__flag');
    panel = await panelInfo(page);
    eq(panel.rows.length, 4, 'the accordion lists only the 4 tracks this video returned');
    sameJson(panel.sequence, ['row:es-419.4', 'divider', 'row:de.3', 'row:zh-Hant.3', 'row:fr.3'], 'the original was moved from player index 2 to the top, above the divider; other tracks keep order');
    sameJson(panel.rows.map((row) => row.name), ['Español (Latinoamérica)', 'Deutsch', '繁體中文', 'Français'], 'non-English native names and regional suffixes are displayed in their own script');
    sameJson(panel.rows.map((row) => row.flagKey), ['mx', 'de', 'tw', 'fr'], 'regional flags follow the track code (Latin American Spanish, Traditional Chinese)');
    ok(panel.rows.every((row) => row.flagLoaded && row.flagBeforeName), 'all four flags load to the left of their names');
    eq(panel.rows.filter((row) => row.code === 'ru').length, 0, 'the preferred Russian language is not invented as a row for this video');
    ok(!panel.rows.some((row) => ['nl', 'ja', 'hi'].includes(row.code)), 'languages from other videos or the catalog are absent');
    eq(panel.rows[0].original, true, 'the top row is the original track of this video');
    eq(panel.rows[0].checked, true, 'the original row is checked because it is playing');
    eq(panel.rows[0].tag, 'Original', 'the top row shows the Original tag');
    eq(panel.rows[1].name, 'Deutsch', 'the first translation below the divider is Deutsch');
    eq(panel.rows[2].name, '繁體中文', 'Traditional Chinese is rendered as 繁體中文');
    eq(panel.rows[3].name, 'Français', 'the last translation is Français');

    await page.locator('#movie_player .yas-lang[data-track-id="zh-Hant.3"]').click();
    await waitPanelClosed(page);
    await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'zh-Hant.3');
    info = await buttonInfo(page);
    eq(info.code, 'ZH', 'after picking Traditional Chinese the active button shows ZH');
    eq(await getActiveId(page), 'zh-Hant.3', 'the actual zh-Hant track chosen from the video list is playing');
    sameJson(await getSetCalls(page), ['zh-Hant.3'], 'setAudioTrack received the exact player track id');
    await waitForStorage(worker, { preferredLanguage: 'zh-hant', autoEnable: true });
    await waitForToast(page, 'Translation on: Chinese (Traditional)');
    ok(true, 'the toast names the selected language in English UI copy');

    await openAccordion(page);
    panel = await panelInfo(page);
    eq(panel.rows[0].checked, false, 'while Traditional Chinese plays, original is unchecked');
    eq(panel.rows[2].checked, true, 'the 繁體中文 row is checked');
    await page.locator('#movie_player .yas-lang[data-track-id="es-419.4"]').click();
    await waitPanelClosed(page);
    await waitForButtonState(page, 'available');
    await waitForToast(page, 'Original audio restored: Spanish (Latin America)');
    ok(true, 'choosing this video\'s original row restores its original audio and names it');
    eq(await getActiveId(page), 'es-419.4', 'the original track es-419.4 is playing again');
    sameJson(await getSetCalls(page), ['zh-Hant.3', 'es-419.4'], 'setAudioTrack received the original track id after the translation');
    await waitForStorage(worker, { preferredLanguage: 'zh-hant', autoEnable: false });
    await page.mouse.move(500, 70);
    info = await waitForButtonColors(page, {
      bg: 'rgba(0, 0, 0, 0)', color: 'rgb(255, 255, 255)', borderColor: 'rgb(255, 255, 255)',
    });
    eq(info.code, 'ZH', 'preferred language stays Traditional Chinese after turning off via the original row');
    eq(info.state, 'available', 'white button remains available for the preferred translation');
    eq(info.bg, 'rgba(0, 0, 0, 0)', 'the transparent outlined button is restored after this off path');

    console.log('\n6. Gear settings: English UI, autoplay for new tabs and videos, current video untouched');
    await openScenario(page, worker, 'gear-on', { lang: 'ru', auto: true });
    await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'ru.3');
    await openAccordion(page);
    await page.locator('#movie_player .yas-panel__gear').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel')?.dataset.view === 'settings');
    panel = await panelInfo(page);
    eq(panel.view, 'settings', 'the gear opens the settings view');
    eq(panel.title, 'Settings', 'settings title is English');
    eq(panel.eyebrow, 'Translation settings', 'settings eyebrow is English');
    ok(panel.gearExists && panel.gearInHead, 'the gear remains in the top head in settings');
    eq(panel.gearExpanded, 'true', 'the gear is highlighted as active in settings');
    eq(panel.switchChecked, true, 'the autoplay switch reflects the stored on value');
    eq(panel.settingTitle, 'Autoplay translation', 'the setting title is translated to English');
    eq(panel.settingSub, 'On new tabs and videos', 'the setting subtitle is translated to English');
    eq(panel.settingState, 'Currently: On', 'the state line is English and says On');
    includes(panel.note, 'new tabs and videos', 'the note explains that the setting applies to new tabs and videos');
    includes(panel.note, 'does not affect the current video', 'the note says that the current video is unaffected');
    includes(panel.note, 'Russian translation', 'the note names the preferred language in English UI copy');
    eq(panel.rows.length, 0, 'settings view does not render language rows');
    await delay(220);
    await page.screenshot({ path: path.join(artifactsDir, 'panel-settings.png'), fullPage: true });

    await page.locator('#movie_player .yas-setting--autoplay .yas-switch').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-setting--autoplay .yas-switch__input')?.checked === false);
    await waitForStorage(worker, { autoEnable: false });
    panel = await panelInfo(page);
    eq(panel.switchChecked, false, 'clicking the switch turns autoplay off');
    eq(panel.settingState, 'Currently: Off', 'the state line changes to Currently: Off');
    eq(await getActiveId(page), 'ru.3', 'turning autoplay off does not interrupt the translation already playing in this video');
    eq((await buttonInfo(page)).state, 'active', 'the current video button stays active');
    await page.locator('#movie_player .yas-arrow').click();
    await waitPanelClosed(page);
    await page.evaluate(() => window.__mock.navigate('gear-off-next', window.__mock.DEFAULT_TRACKS, 'en-US.4'));
    await waitForButtonState(page, 'available');
    await delay(800);
    eq(await getActiveId(page), 'en-US.4', 'with autoplay off the next video starts with original audio');
    sameJson(await getSetCalls(page), [], 'no auto switch call is made on the next video when autoplay is off');
    await page.mouse.move(500, 70);
    info = await waitForButtonColors(page, {
      bg: 'rgba(0, 0, 0, 0)', color: 'rgb(255, 255, 255)', borderColor: 'rgb(255, 255, 255)',
    });
    eq(info.bg, 'rgba(0, 0, 0, 0)', 'the button on the next video is transparent with a white outline');

    await openAccordion(page);
    await page.locator('#movie_player .yas-panel__gear').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel')?.dataset.view === 'settings');
    eq((await panelInfo(page)).switchChecked, false, 'the next video still shows the autoplay switch off');
    await page.locator('#movie_player .yas-setting--autoplay .yas-switch').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-setting--autoplay .yas-switch__input')?.checked === true);
    await waitForStorage(worker, { autoEnable: true });
    await delay(240);
    eq(await getActiveId(page), 'en-US.4', 'turning autoplay on for loaded videos does not switch this video retroactively');
    eq((await buttonInfo(page)).state, 'available', 'the current button stays available for the preferred translation');
    eq((await panelInfo(page)).settingState, 'Currently: On', 'the state line updates to Currently: On');
    await page.locator('#movie_player .yas-arrow').click();
    await waitPanelClosed(page);
    await page.evaluate(() => window.__mock.navigate('gear-on-next', window.__mock.DEFAULT_TRACKS, 'en-US.4'));
    await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'ru.3');
    eq((await buttonInfo(page)).code, 'RU', 'with autoplay on the next video opens active with RU');
    sameJson(await getSetCalls(page), ['ru.3'], 'the next video auto-switched using setAudioTrack ru.3');
    await page.evaluate(() => window.__mock.navigate('gear-next-two', window.__mock.DEFAULT_TRACKS, 'en-US.4'));
    await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'ru.3');
    sameJson(await getSetCalls(page), ['ru.3'], 'autoplay keeps working on one more new video');

    console.log('\n6b. Settings: colorful flags can be replaced by neutral gray code badges everywhere');
    await openAccordion(page);
    await page.locator('#movie_player .yas-panel__gear').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel')?.dataset.view === 'settings');
    panel = await panelInfo(page);
    eq(panel.settingCardCount, 3, 'settings now has three cards: autoplay, marker style, and interface language');
    eq(panel.flagsSwitchChecked, true, 'colorful flags are on by default');
    eq(panel.flagsSettingTitle, 'Colorful language flags', 'marker setting has a clear English title');
    eq(panel.flagsSettingSub, 'Off: neutral gray code badges', 'the subtitle explains what turning flags off does');
    eq(panel.flagsSettingState, 'Currently: Colorful flags', 'marker state line says colorful flags');
    await page.locator('#movie_player .yas-setting--flags .yas-switch').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-setting--flags .yas-switch__input')?.checked === false);
    await waitForStorage(worker, { showFlags: false });
    panel = await panelInfo(page);
    eq(panel.flagsSwitchChecked, false, 'clicking the flags switch turns colorful flags off');
    eq(panel.flagsSettingState, 'Currently: Gray code badges', 'marker state line updates to Gray code badges');
    eq(panel.switchChecked, true, 'the autoplay switch stays unchanged when flags are turned off');
    eq(await getActiveId(page), 'ru.3', 'changing the marker style does not change current audio');
    eq((await buttonInfo(page)).state, 'active', 'changing the marker style does not change the active red button');
    storage = await getStorage(worker);
    eq(storage.autoEnable, true, 'autoplay storage is not touched by the marker setting');

    await page.locator('#movie_player .yas-panel__back').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel')?.dataset.view === 'languages');
    panel = await panelInfo(page);
    eq(panel.view, 'languages', 'the back button returns from settings to the track list');
    eq(panel.rows.length, 8, 'all actual tracks remain listed in neutral mode');
    sameJson(panel.rows.map((row) => row.name), labels, 'native language names are unchanged in neutral mode');
    sameJson(panel.rows.map((row) => row.badgeText), ['EN', 'RU', 'DE', 'FR', 'ES', 'JA', 'KO', 'ZH'], 'each flag is replaced by a rectangle with the short language code');
    ok(panel.rows.every((row) => row.badgeIsSpan && row.badgeBeforeName && !row.hasFlag && row.glyphCount === 0), 'neutral rows show only a rectangle badge immediately left of the name, with no flag image');
    eq(panel.rows[0].original, true, 'the original row remains at the top in neutral mode');
    eq(panel.rows[0].checked, false, 'the original row remains unchecked while Russian plays in neutral mode');
    eq(panel.rows[1].checked, true, 'the playing Русский row remains checked in neutral mode');
    eq(panel.rows.filter((row) => row.checked).length, 1, 'neutral mode still marks exactly the playing track');
    eq((await getActiveId(page)).startsWith('ru.'), true, 'neutral marker style leaves the Russian audio active');
    await delay(240);
    await page.screenshot({ path: path.join(artifactsDir, 'panel-languages-neutral.png'), fullPage: true });
    await page.locator('#movie_player .yas-arrow').click();
    await waitPanelClosed(page);

    const neutralTab = await context.newPage();
    attachErrors(neutralTab, newTabErrors, 'neutral tab');
    await neutralTab.setViewportSize({ width: 1280, height: 880 });
    await neutralTab.goto('https://www.youtube.com/watch?v=neutral-badges-tab', { waitUntil: 'load' });
    await waitForButtonState(neutralTab, 'active');
    await neutralTab.waitForFunction(() => window.__mock.activeId === 'ru.3');
    await openAccordion(neutralTab);
    const neutralPanel = await panelInfo(neutralTab);
    eq(neutralPanel.rows.length, 8, 'a new tab still lists all tracks from the player');
    eq(neutralPanel.rows[2].badgeText, 'DE', 'the new tab renders gray code badges instead of flags');
    ok(neutralPanel.rows.every((row) => row.badgeIsSpan && row.badgeBeforeName && !row.hasFlag), 'the neutral marker setting persists in a new tab');
    await neutralTab.close();
    await page.bringToFront();

    const tabsNow = await worker.evaluate(async () => {
      const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
      return tabs.map((tab) => ({ id: tab.id, url: tab.url, title: tab.title }));
    });
    eq(tabsNow.length, 1, 'one YouTube tab remains for the neutral-mode popup check');
    let neutralPopup = await openPopup(context, extensionId, tabsNow[0], popupErrors);
    await waitPopupState(neutralPopup, 'Translation is on', 'RU');
    let neutralView = await popupInfo(neutralPopup);
    eq(neutralView.flagsMode, 'off', 'popup receives the neutral marker mode from the real page bridge');
    eq(neutralView.selectedFlagVisible, false, 'closed preferred-language control hides its flag in neutral mode');
    eq(neutralView.selectedCode, 'RU', 'closed preferred-language control still shows short code RU');
    sameJson(neutralView.tracks.map((track) => track.codeText), ['EN', 'RU', 'DE', 'FR', 'ES', 'JA', 'KO', 'ZH'], 'popup track rows use gray letter rectangles instead of flags');
    ok(neutralView.tracks.every((track) => track.codeVisible && !track.flagVisible), 'popup hides colorful flags and shows only gray code badges on track rows');
    sameJson(neutralView.tracks.map((track) => track.name), labels, 'popup keeps native names in neutral mode');
    ok(neutralView.bodyHeight <= 600, `neutral-mode popup still fits Chrome's 600px limit (${neutralView.bodyHeight}px ≤ 600px)`);
    await delay(280);
    await neutralPopup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-neutral.png') });

    await neutralPopup.locator('#languageButton').click();
    await neutralPopup.locator('#languageMenu').waitFor({ state: 'visible', timeout: 2000 });
    neutralView = await popupInfo(neutralPopup);
    eq(neutralView.options.length, LANGS.LANGUAGES.length, 'the full preferred-language catalog remains available in neutral mode');
    const optionRuNeutral = neutralView.options.find((option) => option.code === 'ru');
    const optionZhNeutral = neutralView.options.find((option) => option.code === 'zh-hans');
    const optionDeNeutral = neutralView.options.find((option) => option.code === 'de');
    eq(optionRuNeutral?.codeText, 'RU', 'neutral preference row for Russian is a RU rectangle');
    eq(optionRuNeutral?.name, 'Русский', 'neutral preference row keeps native name Русский');
    eq(optionZhNeutral?.codeText, 'ZH', 'neutral preference row for Chinese is a ZH rectangle');
    eq(optionZhNeutral?.name, '简体中文', 'neutral preference row keeps native name 简体中文');
    eq(optionDeNeutral?.codeText, 'DE', 'neutral preference row for German is a DE rectangle');
    ok(neutralView.options.every((option) => option.codeVisible && !option.flagVisible), 'no colorful flags are visible in the neutral preference menu; every option has a code rectangle');
    await delay(120);
    await neutralPopup.locator('#languageMenu').screenshot({ path: path.join(artifactsDir, 'popup-language-menu-neutral.png') });
    await neutralPopup.close();
    neutralPopup = null;
    await page.bringToFront();

    await openAccordion(page);
    await page.locator('#movie_player .yas-panel__gear').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel')?.dataset.view === 'settings');
    eq((await panelInfo(page)).flagsSwitchChecked, false, 'reopening settings shows the flags switch still off');
    await page.locator('#movie_player .yas-setting--flags .yas-switch').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-setting--flags .yas-switch__input')?.checked === true);
    await waitForStorage(worker, { showFlags: true });
    eq((await panelInfo(page)).flagsSettingState, 'Currently: Colorful flags', 'turning the switch back on updates the marker state line');
    await page.locator('#movie_player .yas-panel__back').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel')?.dataset.view === 'languages');
    await waitForFlags(page, '#movie_player .yas-panel .yas-lang__flag');
    panel = await panelInfo(page);
    sameJson(panel.rows.map((row) => row.flagKey), ['us', 'ru', 'de', 'fr', 'es', 'jp', 'kr', 'cn'], 'turning flags back on restores the country flags for every row');
    ok(panel.rows.every((row) => row.flagLoaded && row.flagBeforeName && !row.badgeText), 'flags replace the neutral rectangles again after the switch is turned on');
    await page.locator('#movie_player .yas-arrow').click();
    await waitPanelClosed(page);

    console.log('\n6c. Interface language accordion: seven languages, English default, Russian UI end to end');
    await openAccordion(page);
    await page.locator('#movie_player .yas-panel__gear').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel')?.dataset.view === 'settings');
    panel = await panelInfo(page);
    eq(panel.uiSettingTitle, 'Interface language', 'third settings card is Interface language');
    eq(panel.uiSettingSub, 'Player and popup', 'settings subtitle describes the scope');
    eq(panel.uiGroupLabel, 'Interface language', 'language listbox has an accessible label');
    eq(panel.uiMenuHidden, true, 'interface language accordion starts collapsed');
    eq(panel.uiTrigger.value, 'English', 'collapsed accordion shows the current interface language');
    eq(panel.uiTrigger.title, 'Interface language', 'accordion header title is English');
    eq(panel.uiTrigger.sub, 'Player and popup', 'accordion header subtitle describes the scope');
    eq(panel.uiTrigger.ariaLabel, 'Interface language', 'accordion trigger has an accessible label');
    eq(panel.uiTrigger.expanded, false, 'accordion trigger reports collapsed state');
    eq(panel.uiTrigger.hasPopup, 'listbox', 'accordion trigger announces a listbox popup');
    eq(panel.uiTrigger.hasChevron, true, 'accordion trigger has a chevron');
    eq(panel.uiOptions.length, 7, 'interface language listbox contains seven languages');
    sameJson(panel.uiOptions.map((option) => [option.code, option.text]), [
      ['en', 'English'], ['ru', 'Русский'], ['es', 'Español'], ['fr', 'Français'],
      ['de', 'Deutsch'], ['zh', '简体中文'], ['ar', 'العربية'],
    ], 'seven international interface languages use native names');
    eq(panel.uiOptions.filter((option) => option.selected).map((option) => option.code).join(','), 'en', 'English is the only selected interface language by default');
    eq(panel.uiOptions.filter((option) => option.hasCheck).map((option) => option.code).join(','), 'en', 'English has the only selected check mark');
    eq(await getActiveId(page), 'ru.3', 'before the interface switch the Russian translation is still active');

    await page.locator('#movie_player .yas-ui-picker__trigger').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-ui-picker__trigger')?.getAttribute('aria-expanded') === 'true');
    panel = await panelInfo(page);
    eq(panel.uiTrigger.expanded, true, 'clicking the trigger expands the interface language accordion');
    eq(panel.uiMenuHidden, false, 'the seven-language listbox becomes visible');
    eq(panel.uiOptions.length, 7, 'all seven interface languages are listed when expanded');
    eq(panel.uiOptionsInView, true, 'all seven interface language options are fully visible without scrolling');
    eq(await page.evaluate(() => document.activeElement?.dataset?.uiLang || ''), 'en', 'focus moves to the selected language option when the accordion opens');
    eq(panel.aboveControls, true, 'settings with the expanded language list stay inside the player');
    await delay(180);
    await page.screenshot({ path: path.join(artifactsDir, 'panel-settings-language-menu.png'), fullPage: true });

    await page.locator('#movie_player .yas-ui-picker__option[data-ui-lang="ru"]').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel .yas-panel__title')?.textContent === 'Настройки');
    await waitForStorage(worker, { uiLanguage: 'ru' });
    panel = await panelInfo(page);
    eq(panel.view, 'settings', 'switching interface language keeps the settings view open');
    eq(panel.title, 'Настройки', 'settings title switches to Russian');
    eq(panel.eyebrow, 'Настройки перевода', 'settings eyebrow switches to Russian');
    eq(panel.gearTitle, 'Назад к звуковым дорожкам', 'gear title switches to Russian');
    eq(panel.backExists, true, 'back button remains present');
    eq(panel.settingTitle, 'Автозапуск перевода', 'autoplay title switches to Russian');
    eq(panel.settingSub, 'На новых вкладках и роликах', 'autoplay subtitle switches to Russian');
    eq(panel.settingState, 'Сейчас: Включён', 'autoplay state line switches to Russian');
    eq(panel.flagsSettingTitle, 'Цветные флаги языков', 'flags title switches to Russian');
    eq(panel.flagsSettingSub, 'Выкл.: нейтральные серые плашки с кодами', 'flags subtitle switches to Russian');
    eq(panel.flagsSettingState, 'Сейчас: Цветные флаги', 'flags state line switches to Russian');
    eq(panel.uiSettingTitle, 'Язык интерфейса', 'interface language title switches to Russian');
    eq(panel.uiSettingSub, 'Плеер и popup', 'interface scope switches to Russian');
    eq(panel.uiGroupLabel, 'Язык интерфейса', 'group aria label switches to Russian');
    eq(panel.uiTrigger.value, 'Русский', 'accordion shows the newly selected Russian language');
    eq(panel.uiTrigger.ariaLabel, 'Язык интерфейса', 'accordion trigger label switches to Russian');
    eq(panel.uiTrigger.expanded, false, 'choosing a language collapses the accordion');
    eq(panel.uiMenuHidden, true, 'language list is hidden again after selection');
    eq(panel.uiOptions.length, 7, 'all seven options remain available in Russian UI');
    sameJson(panel.uiOptions.map((option) => [option.code, option.text]), [
      ['en', 'English'], ['ru', 'Русский'], ['es', 'Español'], ['fr', 'Français'],
      ['de', 'Deutsch'], ['zh', '简体中文'], ['ar', 'العربية'],
    ], 'language options keep their native labels in Russian UI');
    eq(panel.uiOptions.filter((option) => option.selected).map((option) => option.code).join(','), 'ru', 'Russian is the only selected option');
    eq(panel.uiOptions.filter((option) => option.hasCheck).map((option) => option.code).join(','), 'ru', 'Russian has the only check mark');
    includes(panel.note, 'Если перевод на язык «Русский» доступен', 'autoplay explanation is Russian and uses the localized language name');
    eq(await getActiveId(page), 'ru.3', 'switching UI to Russian does not change the playing audio');
    eq(await page.evaluate(() => document.activeElement?.classList?.contains('yas-ui-picker__trigger') || false), true, 'focus returns to the language accordion trigger after selection');
    await delay(220);
    await page.screenshot({ path: path.join(artifactsDir, 'panel-settings-ru.png'), fullPage: true });

    await page.locator('#movie_player .yas-panel__back').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel .yas-panel__title')?.textContent === 'Звуковые дорожки');
    await delay(240);
    panel = await panelInfo(page);
    eq(panel.eyebrow, 'Этот ролик', 'audio tracks eyebrow is Russian');
    eq(panel.title, 'Звуковые дорожки', 'audio tracks title is Russian');
    eq(panel.gearTitle, 'Настройки перевода', 'gear title is Russian in the languages view');
    eq(panel.backExists, false, 'back button is only present in settings');
    eq(panel.rows.length, 8, 'track rows are unchanged after localization');
    sameJson(panel.rows.map((row) => row.name), labels, 'native language names are not translated by UI language');
    eq(panel.rows[0].tag, 'Оригинал', 'Original tag is localized in Russian UI');
    eq(panel.rows[1].checked, true, 'playing Russian track remains checked in Russian UI');
    sameJson(panel.rows.map((row) => row.flagKey), ['us', 'ru', 'de', 'fr', 'es', 'jp', 'kr', 'cn'], 'flags remain because marker style is independent of interface language');
    await page.screenshot({ path: path.join(artifactsDir, 'panel-languages-ru.png'), fullPage: true });
    await page.locator('#movie_player .yas-arrow').click();
    await waitPanelClosed(page);
    let ruInfo = await buttonInfo(page);
    eq(ruInfo.code, 'RU', 'button code is unaffected by Russian UI');
    eq(ruInfo.label, 'Выключить перевод и вернуть оригинал', 'active tooltip is Russian');
    eq(ruInfo.arrowLabel, 'Выбрать звуковую дорожку и настройки', 'arrow ARIA label is Russian');
    eq(ruInfo.state, 'active', 'translation is still active after the UI switch');

    await page.locator('#movie_player .yas-btn').click();
    await waitForButtonState(page, 'available');
    await waitForToast(page, 'Включён оригинал: Американский английский');
    ok(true, 'turning off translation in Russian UI shows the Russian original-restored toast');
    eq(await getActiveId(page), 'en-US.4', 'Russian UI button still returns the actual original track');
    eq((await buttonInfo(page)).label, 'Включить перевод — Русский', 'available tooltip is Russian and names the localized target language');
    await waitForStorage(worker, { autoEnable: false });
    await page.locator('#movie_player .yas-btn').click();
    await waitForButtonState(page, 'active');
    await waitForToast(page, 'Перевод включён: Русский');
    ok(true, 'turning translation on in Russian UI shows the Russian translation-on toast');
    eq(await getActiveId(page), 'ru.3', 'Russian UI button still enables the Russian translation');
    await waitForStorage(worker, { autoEnable: true });

    const russianTab = await context.newPage();
    attachErrors(russianTab, newTabErrors, 'russian tab');
    await russianTab.setViewportSize({ width: 1280, height: 880 });
    await russianTab.goto('https://www.youtube.com/watch?v=russian-ui-tab', { waitUntil: 'load' });
    await waitForButtonState(russianTab, 'active');
    await russianTab.waitForFunction(() => window.__mock.activeId === 'ru.3');
    ruInfo = await buttonInfo(russianTab);
    eq(ruInfo.label, 'Выключить перевод и вернуть оригинал', 'a new tab starts with the saved Russian UI labels');
    await openAccordion(russianTab);
    const ruTabPanel = await panelInfo(russianTab);
    eq(ruTabPanel.title, 'Звуковые дорожки', 'new-tab accordion title is Russian');
    eq(ruTabPanel.rows[1].checked, true, 'new tab still auto-plays the Russian track');
    eq(ruTabPanel.rows[0].tag, 'Оригинал', 'new-tab original tag is Russian');
    await russianTab.close();
    await page.bringToFront();

    const russianTabs = await worker.evaluate(async () => {
      const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
      return tabs.map((tab) => ({ id: tab.id, url: tab.url, title: tab.title }));
    });
    eq(russianTabs.length, 1, 'one YouTube tab remains for the Russian popup check');
    let ruPopup = await openPopup(context, extensionId, russianTabs[0], popupErrors);
    await waitPopupState(ruPopup, 'Перевод включён', 'RU');
    let ruPopupView = await popupInfo(ruPopup);
    eq(ruPopupView.htmlLang, 'ru', 'popup document lang is ru');
    eq(ruPopupView.pageTitle, 'Sound & Speed Control for YouTube — звуковые дорожки', 'popup title is localized');
    eq(ruPopupView.flagsMode, 'on', 'colorful flags remain on for the Russian popup check');
    eq(ruPopupView.labelText, 'Язык перевода', 'preferred-language label is Russian');
    eq(ruPopupView.hint, 'Сохраняется для роликов, где есть перевод на этот язык.', 'preferred-language hint is Russian');
    eq(ruPopupView.uiSwitchAria, 'Язык интерфейса', 'header language select has Russian accessible label');
    eq(ruPopupView.uiSelect.value, 'ru', 'popup header select shows the active Russian language');
    eq(ruPopupView.uiSelect.visible, true, 'popup header language select is visible');
    eq(ruPopupView.uiSelect.title, 'Язык интерфейса', 'popup header select title is localized');
    sameJson(ruPopupView.uiSelect.options.map((option) => [option.code, option.text]), [
      ['en', 'English'], ['ru', 'Русский'], ['es', 'Español'], ['fr', 'Français'],
      ['de', 'Deutsch'], ['zh', '简体中文'], ['ar', 'العربية'],
    ], 'popup header offers all seven interface languages with native names');
    eq(ruPopupView.title, 'Перевод включён', 'popup status title is Russian');
    eq(ruPopupView.chip, 'в эфире', 'popup status chip is Russian');
    eq(ruPopupView.scopeText, 'В этом ролике', 'console scope label is Russian');
    eq(ruPopupView.readoutCaption, 'язык', 'readout caption is Russian');
    eq(ruPopupView.previewLabel, 'Кнопка в плеере', 'preview label is Russian');
    eq(ruPopupView.text, 'Сейчас звучит перевод. Повторный клик по кнопке в плеере вернёт оригинальную дорожку.', 'active explanatory text is Russian');
    eq(ruPopupView.languageValue, 'Русский', 'native target language name is unchanged');
    eq(ruPopupView.tracksTitle, 'Звуковые дорожки', 'tracks section title is Russian');
    includes(ruPopupView.footerText, 'слева от автовоспроизведения', 'footer tip is Russian');
    eq(ruPopupView.tracks.find((track) => track.name === 'Русский')?.badge, 'сейчас', 'active track badge is Russian');
    eq(ruPopupView.tracks.find((track) => track.name === 'English (United States)')?.badge, 'оригинал', 'inactive original badge is Russian');
    sameJson(ruPopupView.tracks.map((track) => track.name), labels, 'track names stay native in the Russian popup');
    ok(ruPopupView.bodyHeight <= 600, `Russian popup active state fits Chrome's 600px limit (${ruPopupView.bodyHeight}px ≤ 600px)`);
    await delay(300);
    await ruPopup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-active-ru.png') });

    await ruPopup.locator('#languageButton').click();
    await ruPopup.locator('#languageMenu').waitFor({ state: 'visible', timeout: 2000 });
    ruPopupView = await popupInfo(ruPopup);
    sameJson(ruPopupView.menuGroupLabels, ['Популярные', 'Другие языки'], 'preferred-menu group labels are Russian');
    eq(ruPopupView.options.length, LANGS.LANGUAGES.length, 'full catalog count is unchanged in Russian UI');
    eq(ruPopupView.options.find((option) => option.code === 'ru')?.name, 'Русский', 'native option names stay native in the Russian menu');
    await delay(120);
    await ruPopup.locator('#languageMenu').screenshot({ path: path.join(artifactsDir, 'popup-language-menu-ru.png') });
    await ruPopup.keyboard.press('Escape');
    await ruPopup.locator('#languageMenu').waitFor({ state: 'hidden', timeout: 2000 });

    await ruPopup.locator('#uiLanguageSelect').selectOption('en');
    await waitPopupState(ruPopup, 'Translation is on', 'RU');
    await waitForStorage(worker, { uiLanguage: 'en' });
    ruPopupView = await popupInfo(ruPopup);
    eq(ruPopupView.htmlLang, 'en', 'header switch changes popup HTML lang back to English');
    eq(ruPopupView.pageTitle, 'Sound & Speed Control for YouTube — audio tracks', 'popup title is back in English');
    eq(ruPopupView.labelText, 'Preferred language', 'preferred-language label is back in English');
    eq(ruPopupView.title, 'Translation is on', 'status title is back in English');
    eq(ruPopupView.chip, 'on air', 'status chip is back in English');
    eq(ruPopupView.scopeText, 'In this video', 'console scope is back in English');
    eq(ruPopupView.uiSelect.value, 'en', 'popup header select returns to English');
    eq(ruPopupView.htmlDir, 'ltr', 'English popup uses left-to-right direction');
    eq(ruPopupView.tracks.find((track) => track.name === 'Русский')?.badge, 'now', 'track badges are back in English');
    eq(ruPopupView.footerText.includes("Button sits left of Autoplay"), true, 'footer tip is back in English');
    await ruPopup.locator('#uiLanguageSelect').selectOption('es');
    await waitPopupState(ruPopup, 'La traducción está activa', 'RU');
    await waitForStorage(worker, { uiLanguage: 'es' });
    ruPopupView = await popupInfo(ruPopup);
    eq(ruPopupView.htmlLang, 'es', 'popup header select switches the interface to Spanish');
    eq(ruPopupView.pageTitle, 'Sound & Speed Control for YouTube — pistas de audio', 'popup document title is Spanish');
    eq(ruPopupView.title, 'La traducción está activa', 'popup status title is Spanish');
    eq(ruPopupView.uiSelect.value, 'es', 'popup header select shows Español after switching');
    eq(ruPopupView.htmlDir, 'ltr', 'Spanish popup stays left-to-right');
    await ruPopup.locator('#uiLanguageSelect').selectOption('ar');
    await waitPopupState(ruPopup, 'الترجمة مفعّلة', 'RU');
    await waitForStorage(worker, { uiLanguage: 'ar' });
    ruPopupView = await popupInfo(ruPopup);
    eq(ruPopupView.htmlLang, 'ar', 'popup header select switches the interface to Arabic');
    eq(ruPopupView.htmlDir, 'rtl', 'Arabic popup uses right-to-left direction');
    eq(ruPopupView.title, 'الترجمة مفعّلة', 'popup status title is Arabic');
    eq(ruPopupView.uiSelect.value, 'ar', 'popup header select shows العربية after switching');
    ok(ruPopupView.bodyHeight <= 600, `Arabic popup active state fits Chrome's 600px limit (${ruPopupView.bodyHeight}px ≤ 600px)`);
    await ruPopup.locator('#uiLanguageSelect').selectOption('en');
    await waitPopupState(ruPopup, 'Translation is on', 'RU');
    await waitForStorage(worker, { uiLanguage: 'en' });
    await ruPopup.close();
    ruPopup = null;
    await page.bringToFront();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-control .yas-btn')?.getAttribute('aria-label') === 'Turn off translation and return to original audio');
    eq((await buttonInfo(page)).label, 'Turn off translation and return to original audio', 'English in the popup select updates the open player tooltip back to English');

    console.log('\n6d. Interface language accordion: every supported language switches the open settings');
    const uiCases = [
      ['es', 'Ajustes', 'Español', 'Reproducir traducción automáticamente'],
      ['fr', 'Paramètres', 'Français', 'Lire la traduction automatiquement'],
      ['de', 'Einstellungen', 'Deutsch', 'Übersetzung automatisch abspielen'],
      ['zh', '设置', '简体中文', '自动播放翻译'],
      ['ar', 'الإعدادات', 'العربية', 'تشغيل الترجمة تلقائيًا'],
      ['en', 'Settings', 'English', 'Autoplay translation'],
    ];
    await openAccordion(page);
    await page.locator('#movie_player .yas-panel__gear').click();
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-panel')?.dataset.view === 'settings');
    for (const [code, expectedTitle, expectedLabel, expectedAutoplayTitle] of uiCases) {
      await page.locator('#movie_player .yas-ui-picker__trigger').click();
      await page.waitForFunction(() => document.querySelector('#movie_player .yas-ui-picker__trigger')?.getAttribute('aria-expanded') === 'true');
      await page.locator(`#movie_player .yas-ui-picker__option[data-ui-lang="${code}"]`).click();
      await page.waitForFunction((wantedTitle) => {
        const panel = document.querySelector('#movie_player .yas-panel');
        return panel?.dataset.view === 'settings' && panel.querySelector('.yas-panel__title')?.textContent === wantedTitle;
      }, expectedTitle);
      await waitForStorage(worker, { uiLanguage: code });
      const languagePanel = await panelInfo(page);
      eq(languagePanel.title, expectedTitle, `settings title is localized for ${code}`);
      eq(languagePanel.uiTrigger.value, expectedLabel, `collapsed accordion shows ${expectedLabel}`);
      eq(languagePanel.uiTrigger.expanded, false, `choosing ${code} collapses the accordion`);
      eq(languagePanel.uiMenuHidden, true, `language list is hidden after choosing ${code}`);
      eq(languagePanel.uiOptions.filter((option) => option.selected).map((option) => option.code).join(','), code, `only ${code} is selected`);
      eq(languagePanel.uiOptions.filter((option) => option.hasCheck).map((option) => option.code).join(','), code, `only ${code} has the check mark`);
      eq(languagePanel.uiOptions.length, 7, `seven language options remain in the DOM for ${code}`);
      eq(languagePanel.settingTitle, expectedAutoplayTitle, `autoplay title is localized for ${code}`);
      eq(languagePanel.panelDir, code === 'ar' ? 'rtl' : 'ltr', `panel direction for ${code}`);
      eq(languagePanel.panelLang, code, `panel language attribute for ${code}`);
      eq(await getActiveId(page), 'ru.3', `changing interface language to ${code} does not switch audio`);
    }
    await page.locator('#movie_player .yas-arrow').click();
    await waitPanelClosed(page);

    console.log('\n7. Loading state: locked toggle, empty accordion message, then recovery');
    await openScenario(page, worker, 'loading-state', { lang: 'ru', auto: false });
    await waitForButtonState(page, 'available');
    await page.evaluate(() => window.__mock.setAvailableMode('loading'));
    info = await waitForButtonState(page, 'loading');
    info = await waitForButtonColors(page, { borderColor: 'rgba(0, 0, 0, 0)', ringOpacity: '1', ringAnimation: 'yas-border-spin' });
    eq(info.disabled, true, 'while the player returns no tracks the toggle is disabled');
    eq(info.label, 'Checking available translations…', 'the loading tooltip is English');
    eq(info.arrowDisabled, false, 'the arrow remains available during loading');
    eq(info.bg, 'rgba(0, 0, 0, 0)', 'the loading button stays transparent instead of using a filled pill');
    eq(info.borderColor, 'rgba(0, 0, 0, 0)', 'the static outline yields to the animated loading ring');
    eq(info.ringOpacity, '1', 'the loading ring around the voice capsule is visible');
    eq(info.ringAnimation, 'yas-border-spin', 'the voice capsule border uses the circular loading animation');
    includes(info.ringImage, 'conic-gradient', 'the animated border is drawn as a gradient arc around the capsule');
    eq(info.markExists, false, 'no spinner or reserved icon slot exists inside the loading button');
    eq(info.buttonChildCount, 2, 'loading still leaves only the wave and language code inside the button');
    const ringAngleOne = await page.evaluate(() => getComputedStyle(document.querySelector('#movie_player .yas-voice'), '::after').getPropertyValue('--yas-border-angle').trim());
    await delay(120);
    const ringAngleTwo = await page.evaluate(() => getComputedStyle(document.querySelector('#movie_player .yas-voice'), '::after').getPropertyValue('--yas-border-angle').trim());
    ok(ringAngleOne && ringAngleTwo && ringAngleOne !== ringAngleTwo, `the loading arc advances around the border (${ringAngleOne} → ${ringAngleTwo})`);
    await page.screenshot({ path: path.join(artifactsDir, 'player-loading.png'), fullPage: true });
    await openAccordion(page);
    panel = await panelInfo(page);
    eq(panel.rows.length, 0, 'the loading accordion lists no invented languages');
    eq(panel.emptyText, 'Looking for audio tracks…', 'the loading accordion shows an English checking message');
    await page.locator('#movie_player .yas-arrow').click();
    await waitPanelClosed(page);
    await page.evaluate(() => window.__mock.setAvailableMode('ok'));
    await waitForButtonState(page, 'available');
    ok(true, 'tracks become available again when the player recovers');

    console.log('\n8. Switch failure: English timeout error, unlock, and original audio remains');
    await openScenario(page, worker, 'switch-error', { lang: 'ru', auto: false });
    await waitForButtonState(page, 'available');
    await page.evaluate(() => window.__mock.setSilentSwitch(true));
    await page.locator('#movie_player .yas-btn').click();
    info = await waitForButtonState(page, 'switching');
    info = await waitForButtonColors(page, { borderColor: 'rgba(0, 0, 0, 0)', ringOpacity: '1', ringAnimation: 'yas-border-spin' });
    eq(info.disabled, true, 'while switching the toggle is disabled');
    eq(info.label, 'Switching audio track…', 'the switching tooltip is English');
    eq(info.ringOpacity, '1', 'the animated border replaces the inner spinner while switching tracks');
    eq(info.ringAnimation, 'yas-border-spin', 'switching uses the same circular border loading animation');
    eq(info.markExists, false, 'switching adds no spinner slot inside the compact button');
    eq(info.borderColor, 'rgba(0, 0, 0, 0)', 'the static outline is hidden beneath the switching ring');
    await page.screenshot({ path: path.join(artifactsDir, 'player-switching.png'), fullPage: true });
    await waitForButtonState(page, 'available', 6500);
    await waitForToast(page, "Couldn't switch the audio track. Please try again.");
    ok(true, 'after the confirmation timeout an English error is shown and the button unlocks');
    eq(await getActiveId(page), 'en-US.4', 'after the failed switch the original audio is still playing');
    await page.evaluate(() => window.__mock.setSilentSwitch(false));

    console.log('\n9. Popup: English UI, native names and flags, active state, flag picker and unavailable language');
    await openScenario(page, worker, 'popup-active', { lang: 'ru', auto: true });
    await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'ru.3');
    const targetTabs = await worker.evaluate(async () => {
      const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
      return tabs.map((tab) => ({ id: tab.id, url: tab.url, title: tab.title }));
    });
    eq(targetTabs.length, 1, 'exactly one YouTube tab is open for the popup test');
    const targetTab = targetTabs[0];

    popup = await openPopup(context, extensionId, targetTab, popupErrors);
    await waitPopupState(popup, 'Translation is on', 'RU');
    await waitForFlags(popup, '#selectedFlag');
    let view = await popupInfo(popup);
    eq(view.stubError, null, 'the test stub for chrome.tabs.query installed without errors');
    eq(view.htmlLang, 'en', 'popup document language is English');
    eq(view.pageTitle, 'Sound & Speed Control for YouTube — audio tracks', 'popup title is English');
    eq(view.labelText, 'Preferred language', 'popup language label is English');
    eq(view.hint, 'Saved for videos that offer a translation into this language.', 'popup hint is English');
    eq(view.title, 'Translation is on', 'popup shows active state in English');
    eq(view.cardStatus, 'active', 'status card is active');
    eq(view.chip, 'on air', 'status chip says on air');
    eq(view.code, 'RU', 'big readout code is RU');
    eq(view.languageValue, 'Русский', 'native name Русский is shown in the preferred-language control');
    eq(view.selectedCode, 'RU', 'preferred language code is RU');
    eq(view.selectedFlagKey, 'ru', 'preferred-language control shows the Russian flag');
    eq(view.selectedFlagLoaded, true, 'selected flag image loaded');
    eq(view.menuHidden, true, 'language menu starts closed');
    eq(view.menuExpanded, 'false', 'language button reports menu collapsed');
    eq(view.buttonDisabled, false, 'language button is enabled');
    eq(view.autoNote, 'your choice', 'a stored Russian preference differs from the en-US browser UI and is noted as your choice');
    eq(view.preview, 'active', 'button preview is active');
    eq(view.count, '08', 'track count is 08');
    eq(view.tracks.length, 8, 'popup lists all 8 player tracks');
    sameJson(view.tracks.map((track) => track.name), ['English (United States)', 'Русский', 'Deutsch', 'Français', 'Español', '日本語', '한국어', '简体中文'], 'popup track names use native language names too');
    sameJson(view.tracks.map((track) => track.flagKey), ['us', 'ru', 'de', 'fr', 'es', 'jp', 'kr', 'cn'], 'popup track rows have matching flags');
    ok(view.tracks.every((track) => track.flagLoaded && track.flagBeforeName), 'popup track flags load immediately left of the names');
    eq(view.tracks[0].active, false, 'original track row is not playing while the Russian translation is on');
    eq(view.tracks[0].original, true, 'original track row is marked original');
    eq(view.tracks[0].badge, 'original', 'inactive original row has the original badge');
    eq(view.tracks[1].active, true, 'Russian translation row is playing');
    eq(view.tracks[1].target, true, 'Russian translation row is the target');
    eq(view.tracks[1].badge, 'now', 'playing Russian row shows the now badge');
    eq(view.tracks[2].active, false, 'German translation row is not active');
    eq(view.tracks[2].name, 'Deutsch', 'unused translation is still in its native language');
    eq(view.bodyWidth, 380, 'popup width is 380 px');
    ok(view.bodyHeight <= 600, `popup active content fits Chrome's 600px limit (${view.bodyHeight}px ≤ 600px)`);
    includes(view.footerText, 'left of Autoplay', 'English footer explains the new position');
    await delay(340);
    await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-active.png') });

    await popup.locator('#languageButton').click();
    await popup.locator('#languageMenu').waitFor({ state: 'visible', timeout: 2000 });
    await waitForFlags(popup, '#languageMenu img.flag');
    view = await popupInfo(popup);
    eq(view.menuHidden, false, 'clicking the preferred-language control opens its menu');
    eq(view.menuExpanded, 'true', 'aria-expanded reflects the open menu');
    eq(view.options.length, LANGS.LANGUAGES.length, 'the preference menu lists the full language catalog');
    const optionRu = view.options.find((option) => option.code === 'ru');
    const optionZh = view.options.find((option) => option.code === 'zh-hans');
    const optionDe = view.options.find((option) => option.code === 'de');
    const optionNl = view.options.find((option) => option.code === 'nl');
    eq(optionRu?.name, 'Русский', 'preference menu option for Russian is Русский');
    eq(optionZh?.name, '简体中文', 'preference menu option for Chinese is 简体中文');
    eq(optionDe?.name, 'Deutsch', 'preference menu option for German is Deutsch');
    eq(optionNl?.name, 'Nederlands', 'preference menu option for Dutch is Nederlands');
    eq(optionRu?.flagKey, 'ru', 'Russian option has the Russian flag');
    eq(optionZh?.flagKey, 'cn', 'Simplified Chinese option has the China flag');
    ok(!view.options.some((option) => ['Russian', 'Chinese (Simplified)', 'German'].includes(option.name)), 'preference options do not use English-translated language names');
    ok(view.options.every((option) => option.flagLoaded && option.flagBeforeName), 'every preference option is a loaded flag immediately left of the native name');
    ok(optionRu?.selected === true, 'the current preference option is marked selected');
    eq(optionRu?.checkVisible, true, 'the selected option shows its check mark');
    eq(view.options.filter((option) => option.checkVisible).length, 1, 'only the selected preference option shows a check mark');
    await popup.locator('#languageMenu').screenshot({ path: path.join(artifactsDir, 'popup-language-menu.png') });
    await popup.locator('#languageMenu .lang-option[data-code="de"]').click();
    await popup.locator('#languageMenu').waitFor({ state: 'hidden', timeout: 2000 });
    await waitPopupState(popup, 'Translation is on', 'DE');
    view = await popupInfo(popup);
    eq(view.cardStatus, 'active', 'after choosing German the active card stays active');
    eq(view.code, 'DE', 'readout code is DE');
    eq(view.languageValue, 'Deutsch', 'selected native name is Deutsch');
    eq(view.selectedFlagKey, 'de', 'selected flag changed to German');
    eq(view.preview, 'active', 'button preview stays active');
    eq(view.tracks.find((track) => track.name === 'Deutsch')?.active, true, 'Deutsch track row became playing');
    eq(view.tracks.find((track) => track.name === 'Deutsch')?.target, true, 'Deutsch track row is also target');
    let pageInfo = await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'de.3');
    eq(pageInfo.code, 'DE', 'page button also shows DE');
    eq(await getActiveId(page), 'de.3', 'choosing German in the popup switched audio in the page automatically');
    await waitForStorage(worker, { preferredLanguage: 'de', autoEnable: true });

    await selectPopupLanguage(popup, 'uk');
    await waitPopupState(popup, 'No translation yet', 'UK');
    view = await popupInfo(popup);
    eq(view.cardStatus, 'unavailable', 'unavailable card shows for a language absent from the video');
    eq(view.chip, 'unavailable', 'chip is unavailable');
    eq(view.code, 'UK', 'readout code is UK');
    eq(view.languageValue, 'Українська', 'selected native name is Українська');
    eq(view.selectedFlagKey, 'ua', 'selected flag is Ukraine');
    includes(view.text, 'Ukrainian', 'unavailable English sentence names the chosen language');
    eq(view.preview, 'unavailable', 'button preview shows the lock');
    eq(view.count, '08', 'track list remains visible when preferred language is unavailable');
    pageInfo = await waitForButtonState(page, 'unavailable');
    eq(pageInfo.disabled, true, 'real page toggle is locked for Ukrainian');
    eq(pageInfo.code, 'UK', 'real page button shows UK');
    eq(await getActiveId(page), 'de.3', 'choosing an unavailable preferred language did not stop the German track already playing');
    await delay(340);
    await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-unavailable.png') });

    await selectPopupLanguage(popup, 'ru');
    await waitPopupState(popup, 'Translation is on', 'RU');
    pageInfo = await waitForButtonState(page, 'active');
    await page.waitForFunction(() => window.__mock.activeId === 'ru.3');
    eq(pageInfo.code, 'RU', 'page button returns to RU');
    eq(await getActiveId(page), 'ru.3', 'choosing Russian again auto-switched audio to ru.3');
    eq((await popupInfo(popup)).languageValue, 'Русский', 'popup shows Русский after returning to Russian');
    await popup.close();
    popup = null;
    await page.bringToFront();

    console.log('\n10. Popup with autoplay off: available state, native picker, no implicit audio switch');
    await openScenario(page, worker, 'popup-available', { lang: 'ru', auto: false });
    await waitForButtonState(page, 'available');
    popup = await openPopup(context, extensionId, targetTab, popupErrors);
    await waitPopupState(popup, 'Translation available', 'RU');
    view = await popupInfo(popup);
    eq(view.cardStatus, 'available', 'popup shows the available card when translation is off');
    eq(view.chip, 'available', 'chip is available');
    eq(view.code, 'RU', 'readout code is RU');
    eq(view.languageValue, 'Русский', 'selected native name is Русский');
    eq(view.preview, 'available', 'button preview is the white available state');
    eq(view.tracks.find((track) => track.name === 'English (United States)')?.active, true, 'original row is playing');
    eq(view.tracks.find((track) => track.name === 'English (United States)')?.badge, 'now', 'playing original row says now');
    eq(view.tracks.find((track) => track.name === 'Русский')?.target, true, 'Russian row is marked target');
    eq(view.tracks.find((track) => track.name === 'Русский')?.active, false, 'Russian row is not active while off');
    eq(view.tracks.find((track) => track.name === 'Русский')?.badge, 'target', 'Russian row badge says target');
    eq(view.autoNote, 'your choice', 'stored Russian preference is noted as your choice when the browser UI is en-US');
    ok(view.bodyHeight <= 600, `popup available content fits Chrome's 600px limit (${view.bodyHeight}px ≤ 600px)`);

    await selectPopupLanguage(popup, 'de');
    await waitPopupState(popup, 'Translation available', 'DE');
    view = await popupInfo(popup);
    eq(view.title, 'Translation available', 'choosing German with autoplay off does not turn it on automatically');
    eq(view.cardStatus, 'available', 'status card remains available');
    eq(view.code, 'DE', 'readout code is DE');
    eq(view.languageValue, 'Deutsch', 'selected native name is Deutsch');
    eq(view.selectedFlagKey, 'de', 'selected flag is Germany');
    eq(view.preview, 'available', 'button preview stays white');
    eq(view.autoNote, 'your choice', 'a preference different from browser language is noted as your choice');
    eq(view.tracks.find((track) => track.name === 'Deutsch')?.target, true, 'Deutsch row is now target');
    eq(view.tracks.find((track) => track.name === 'Deutsch')?.active, false, 'Deutsch row is not active');
    eq(view.tracks.find((track) => track.name === 'Deutsch')?.badge, 'target', 'Deutsch target row has target badge');
    eq(view.tracks.find((track) => track.name === 'English (United States)')?.active, true, 'original row remains active');
    await waitForStorage(worker, { preferredLanguage: 'de', autoEnable: false });
    await delay(340);
    await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'popup-available.png') });
    pageInfo = await waitForButtonState(page, 'available');
    eq(pageInfo.code, 'DE', 'page button updates to DE');
    eq(await getActiveId(page), 'en-US.4', 'page audio stays on the original track');
    sameJson(await getSetCalls(page), [], 'changing preferred language with autoplay off makes no setAudioTrack call');

    await selectPopupLanguage(popup, 'uk');
    await waitPopupState(popup, 'No translation yet', 'UK');
    view = await popupInfo(popup);
    eq(view.cardStatus, 'unavailable', 'Ukrainian absent from this video shows unavailable');
    eq(view.languageValue, 'Українська', 'native Ukrainian name remains Українська');
    eq(view.selectedFlagKey, 'ua', 'Ukrainian flag is shown for unavailable selection');
    eq(view.preview, 'unavailable', 'button preview shows lock for Ukrainian');
    await popup.close();
    popup = null;
    ok(popupErrors.length === 0, `popup completed all states with no console errors${popupErrors.length ? ': ' + popupErrors.join(' | ') : ''}`);
    await page.bringToFront();

    console.log('\n11. Outside a video: controls removed, state idle, English popup idle view fits');
    await page.evaluate(() => window.__mock.returnHome());
    await page.waitForFunction(() => !document.querySelector('#movie_player .yas-control'), null, { timeout: 5000 });
    ok(true, 'leaving the video page removes the control group from the player');
    eq(await page.evaluate(() => Boolean(document.querySelector('#movie_player .yas-panel'))), false, 'no accordion remains outside a video page');
    const idleReply = await worker.evaluate(async (tabId) => chrome.tabs.sendMessage(tabId, { type: 'YAS_GET_STATE' }), targetTab.id);
    eq(idleReply.state.status, 'idle', 'bridge state becomes idle outside a watched video');
    eq(idleReply.state.reason, 'not-watch', 'idle reason is not-watch');
    eq(idleReply.state.videoId, '', 'old videoId is cleared in idle state');

    popup = await openPopup(context, extensionId, targetTab, popupErrors);
    await popup.waitForFunction(() => document.querySelector('#statusTitle')?.textContent === 'Open a video', null, { timeout: 6000 });
    view = await popupInfo(popup);
    eq(view.cardStatus, 'idle', 'popup outside a video shows idle card');
    eq(view.title, 'Open a video', 'idle popup title is English');
    includes(view.text, 'Autoplay', 'idle popup hint names the new Autoplay-relative position');
    ok(view.bodyHeight <= 600, `popup idle content fits Chrome's 600px limit (${view.bodyHeight}px ≤ 600px)`);
    ok(view.options.length === LANGS.LANGUAGES.length, 'idle popup still offers the full preferred-language catalog');
    await popup.close();
    popup = null;
    ok(popupErrors.length === 0, `popup idle state also has no console errors${popupErrors.length ? ': ' + popupErrors.join(' | ') : ''}`);

    console.log('\n12. Playback speed: compact −/number/+, vertical hover presets, ±0.05, persistence and keyboard fallback');
    await openScenario(page, worker, 'speed-hover', { lang: 'uk', auto: false });
    await waitForButtonState(page, 'unavailable');
    await page.mouse.move(520, 70);
    const initialSpeed = await speedInfo(page);
    ok(Boolean(initialSpeed && initialSpeed.exists), 'the speed control exists in the player');
    eq(initialSpeed.text, '1×', 'the compact speed control shows the current number between minus and plus');
    eq(initialSpeed.open, false, 'the speed rail starts closed');
    eq(initialSpeed.expanded, false, 'the toggle reports its collapsed state');
    eq(initialSpeed.toggleLabel, 'Playback speed 1×. Choose a speed.', 'the compact control has a descriptive English label');
    eq(initialSpeed.toggleTitle, initialSpeed.toggleLabel, 'title and aria-label match for the speed toggle');
    eq(initialSpeed.railLabel, 'Playback speed', 'the expanded rail has an accessible group name');
    ok(initialSpeed.railIdMatches, 'aria-controls points to the speed rail');
    eq(initialSpeed.railVisibility, 'hidden', 'the collapsed rail is not exposed to the pointer');
    eq(initialSpeed.railPointerEvents, 'none', 'a closed rail cannot receive input');
    eq(initialSpeed.railLayoutWidth, 96, 'the vertical preset rail is laid out as a narrow column');
    eq(initialSpeed.railLayoutHeight, 240, 'the closed vertical rail keeps room for five large preset rows');
    eq(Math.round(initialSpeed.compactRect.width), 134, 'the outlined compact − / number / + group is the only visible speed control when collapsed');
    eq(Math.round(initialSpeed.compactRect.height), 28, 'the compact speed group fits the player control-bar height');
    eq(initialSpeed.compactBackground, 'rgba(0, 0, 0, 0)', 'the speed capsule has a transparent background');
    eq(initialSpeed.compactBorderColor, 'rgb(255, 255, 255)', 'the speed capsule is surrounded by a white outline');
    eq(initialSpeed.compactBorderWidth, 1, 'the speed outline uses the same rendered stroke thickness as the voice capsule');
    eq(initialSpeed.compactShadow, 'none', 'the speed capsule has no filled halo or shadow');
    sameJson(initialSpeed.compactOrder, ['minus', 'toggle', 'plus'], 'the compact widget consists of minus, current-value trigger, and plus in that order');
    eq(initialSpeed.toggleValueFontSize, 14, 'the current number is optically matched to the 14 px wave icon at rest');
    eq(initialSpeed.toggleValueFontWeight, 400, 'the current speed uses the regular timer weight, not bold');
    includes(initialSpeed.toggleValueFontFamily, 'Roboto', 'the current number uses the same Roboto-first font family as the timer');
    eq(initialSpeed.toggleValueColor, 'rgba(255, 255, 255, 0.9)', 'the resting current number uses the timer-like light neutral color');
    eq(initialSpeed.toggleBackground, 'rgba(0, 0, 0, 0)', 'the resting current number has no halo or separate background');
    eq(initialSpeed.presetFontSize, 18, 'vertical preset numbers are larger and easier to read');
    ok(initialSpeed.buttons.filter((button) => button.action === 'preset').every((button) => button.fontWeight === 400), 'all preset numbers use regular weight, including the active state');
    ok(initialSpeed.buttons.filter((button) => button.action === 'preset').every((button) => button.fontFamily.includes('Roboto')), 'preset numbers share the timer font family');
    ok(initialSpeed.buttons.every((button) => button.scale === 1), 'minus and plus start at their normal size');
    ok(initialSpeed.isFirstInGroup, 'speed is the first control in the group, before the voice toggle');
    ok(initialSpeed.clearsVoice, 'the closed speed control sits left of the voice switch without overlapping it');
    ok(initialSpeed.modified === false, 'default speed is not marked as changed');
    sameJson(
      initialSpeed.buttons.map((button) => button.text),
      ['−', '1×', '1.25×', '1.5×', '1.75×', '2×', '+'],
      'the logical control order is minus, five presets, and plus'
    );
    sameJson(
      initialSpeed.buttons.map((button) => button.action),
      ['minus', 'preset', 'preset', 'preset', 'preset', 'preset', 'plus'],
      'the buttons keep minus, preset, plus semantics for assistive technology'
    );
    sameJson(
      initialSpeed.buttons.filter((button) => button.action === 'preset').map((button) => button.value),
      ['1', '1.25', '1.5', '1.75', '2'],
      'the five preset segments are exactly 1, 1.25, 1.5, 1.75 and 2'
    );
    sameJson(initialSpeed.buttons.filter((button) => button.pressed).map((button) => button.value), ['1'], 'the 1× preset is marked active while the actual speed is 1×');
    sameJson(
      initialSpeed.railPresetOrder,
      ['2×', '1.75×', '1.5×', '1.25×', '1×'],
      'the vertical menu lists presets from fastest at the top to slowest at the bottom'
    );
    const ascendingPresets = initialSpeed.buttons.filter((button) => button.action === 'preset');
    ok(ascendingPresets.every((button, index) => index === 0 || ascendingPresets[index - 1].top > button.top), 'faster presets are physically above slower presets in the vertical rail');
    eq(initialSpeed.buttons.find((button) => button.action === 'minus').label, 'Decrease playback speed to 0.95×', 'minus announces the fine target 0.95×');
    eq(initialSpeed.buttons.find((button) => button.action === 'plus').label, 'Increase playback speed to 1.05×', 'plus announces the fine target 1.05×');
    eq(initialSpeed.buttons.find((button) => button.action === 'preset' && button.value === '1.25').label, 'Set playback speed to 1.25×', 'each preset segment has its own accessible label');
    ok(initialSpeed.buttons.every((button) => !button.disabled), 'minus and plus are both enabled at 1×');
    eq(await getActiveId(page), 'en-US.4', 'speed UI is present independently of lacking a preferred translation');
    const unavailableVoice = await buttonInfo(page);
    eq(unavailableVoice.state, 'unavailable', 'the voice switch is still locked because Ukrainian is unavailable');
    eq(unavailableVoice.borderColor, 'rgba(255, 255, 255, 0.32)', 'the unavailable toggle keeps a dimmed neutral outline');
    eq(unavailableVoice.bg, 'rgba(0, 0, 0, 0)', 'the unavailable toggle also stays transparent');
    eq(unavailableVoice.ringOpacity, '0', 'no loading ring is shown for an unavailable translation');
    eq(unavailableVoice.borderWidth, initialSpeed.compactBorderWidth, 'both outlined capsules use the same rendered border thickness');
    eq(unavailableVoice.waveWidth, 14, 'the sound-wave icon is 14 px wide here too');
    eq(initialSpeed.toggleValueFontSize, unavailableVoice.waveWidth, 'the resting speed number and sound-wave icon share the same 14 px optical size');
    sameJson(await page.evaluate(() => window.__mock.playbackRateCalls), [], 'showing the speed control does not change playback');
    eq((await getStorage(worker)).playbackRate, undefined, 'no speed preference is written before the user chooses one');
    const speedCounters = await getCounters(page);

    await page.locator('#movie_player .yas-speed__step--plus').hover();
    await delay(240);
    let hoveredStep = await speedInfo(page);
    ok(hoveredStep.buttons.find((button) => button.action === 'plus').scale > 1.3, 'hovering plus enlarges it under the pointer');
    eq(hoveredStep.buttons.find((button) => button.action === 'plus').backgroundColor, 'rgba(0, 0, 0, 0)', 'the enlarged plus has no halo or hover background');
    ok(hoveredStep.buttons.find((button) => button.action === 'minus').scale === 1, 'the neighbouring minus stays at normal size while plus is hovered');
    eq(hoveredStep.open, false, 'hovering plus does not expand an accordion');
    eq(hoveredStep.railVisibility, 'hidden', 'the preset rail stays hidden while plus is hovered');
    eq(hoveredStep.toggleValueFontSize, 14, 'the resting number keeps its optically matched 14 px size while only plus is hovered');
    sameJson(await page.evaluate(() => window.__mock.playbackRateCalls), [], 'hovering plus never changes the actual speed');

    await page.locator('#movie_player .yas-speed__step--minus').hover();
    await delay(240);
    hoveredStep = await speedInfo(page);
    ok(hoveredStep.buttons.find((button) => button.action === 'minus').scale > 1.3, 'hovering minus enlarges it under the pointer');
    eq(hoveredStep.buttons.find((button) => button.action === 'minus').backgroundColor, 'rgba(0, 0, 0, 0)', 'the enlarged minus has no halo or hover background');
    ok(hoveredStep.buttons.find((button) => button.action === 'plus').scale <= 1.01, 'plus shrinks back after the pointer leaves it');
    eq(hoveredStep.open, false, 'hovering minus does not expand an accordion');
    eq(hoveredStep.railVisibility, 'hidden', 'the preset rail stays hidden while minus is hovered');
    eq(hoveredStep.toggleValueFontSize, 14, 'the resting number keeps its optically matched 14 px size while only minus is hovered');
    await page.mouse.move(520, 70);
    await delay(160);

    const toggleCenter = await centerOf(page.locator('#movie_player .yas-speed__toggle'));
    const minusCenter = await centerOf(page.locator('#movie_player .yas-speed__step--minus'));

    // Случайный проход через индикатор после ± не должен мгновенно открывать меню.
    await page.locator('#movie_player .yas-speed__step--plus').hover();
    await page.mouse.move(toggleCenter[0], toggleCenter[1], { steps: 3 });
    await delay(100);
    let intentSpeed = await speedInfo(page);
    eq(intentSpeed.open, false, 'a pass from plus through the number does not open the menu immediately');
    await page.mouse.move(minusCenter[0], minusCenter[1], { steps: 3 });
    await delay(360);
    intentSpeed = await speedInfo(page);
    eq(intentSpeed.open, false, 'passing on from the number to minus cancels the pending hover-intent open');
    eq(intentSpeed.railVisibility, 'hidden', 'the preset rail stays hidden during a quick plus-to-minus pass');
    await page.mouse.move(520, 70);
    await delay(60);

    // Если задержаться на числе после ±, меню открывается, но не раньше задержки.
    await page.locator('#movie_player .yas-speed__step--plus').hover();
    const intentStartedAt = Date.now();
    await page.mouse.move(toggleCenter[0], toggleCenter[1], { steps: 3 });
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-speed')?.dataset.open === 'true', null, { timeout: 1500 });
    const intentElapsed = Date.now() - intentStartedAt;
    ok(intentElapsed >= 250, `after plus or minus, a deliberate dwell opens the presets with hover intent rather than instantly (${intentElapsed} ms)`);
    let intentOpened = await waitForSpeedOpen(page);
    eq(intentOpened.open, true, 'holding the pointer on the number after plus or minus opens the vertical presets');
    eq(intentOpened.expanded, true, 'the hover-intent open reports its expanded state');
    await page.mouse.move(520, 70);
    await waitForSpeedClosed(page);
    await delay(50);

    // Клик во время ожидания раскрывает меню сразу.
    await page.locator('#movie_player .yas-speed__step--plus').hover();
    await page.mouse.move(toggleCenter[0], toggleCenter[1], { steps: 3 });
    await delay(80);
    intentSpeed = await speedInfo(page);
    eq(intentSpeed.open, false, 'the menu is still waiting 80 ms after entering the number from plus');
    await page.mouse.down();
    await page.mouse.up();
    const clickedDuringIntent = await speedInfo(page);
    eq(clickedDuringIntent.open, true, 'clicking the number during hover-intent waiting opens the presets immediately');
    eq(clickedDuringIntent.expanded, true, 'the immediate click-open reports its expanded state');
    await waitForSpeedOpen(page);
    await page.locator('.mock-meta h1').click();
    await waitForSpeedClosed(page);

    await page.locator('#movie_player .yas-speed__toggle').hover();
    const directOpen = await speedInfo(page);
    eq(directOpen.open, true, 'coming to the number directly from the video opens the menu without hover-intent delay');
    let openedSpeed = await waitForSpeedOpen(page);
    eq(openedSpeed.open, true, 'hovering the compact current number opens the vertical rail without a click');
    eq(openedSpeed.expanded, true, 'the toggle reports its expanded state');
    eq(openedSpeed.railVisibility, 'visible', 'the opened rail is visible');
    eq(openedSpeed.railOpacity, '1', 'the opened rail is fully opaque');
    eq(openedSpeed.railPointerEvents, 'auto', 'the opened rail accepts pointer input');
    eq(openedSpeed.railWidth, 96, 'the opened rail is a narrow vertical column');
    eq(openedSpeed.railHeight, 240, 'the opened rail shows five large preset rows');
    ok(openedSpeed.railAboveToggle, 'the preset rail opens upward above the number');
    ok(openedSpeed.railCenteredOverToggle, 'the vertical rail is centered over its accordion trigger');
    ok(openedSpeed.clearsVoice, 'the vertical rail does not overlap the voice switch');
    sameJson(openedSpeed.toggleRect, initialSpeed.toggleRect, 'the compact speed number stays under the pointer');
    sameJson(openedSpeed.voiceRect, initialSpeed.voiceRect, 'hover expansion does not shift the voice switch or other controls');
    eq(openedSpeed.toggleValueFontSize, 18, 'the current number grows to 18 px when its accordion is hovered and open');
    eq(openedSpeed.toggleValueFontWeight, 400, 'the enlarged current number stays regular weight');
    includes(openedSpeed.toggleValueFontFamily, 'Roboto', 'the enlarged current number keeps the timer font family');
    eq(openedSpeed.toggleValueColor, initialSpeed.toggleValueColor, 'opening the menu does not tint the current number pink');
    eq(openedSpeed.toggleBackground, 'rgba(0, 0, 0, 0)', 'hovering the current number adds no halo behind it');
    eq(openedSpeed.presetFontSize, 18, 'all preset numbers are rendered at the larger menu size');
    ok(openedSpeed.buttons.filter((button) => button.action === 'preset').every((button) => button.fontWeight === 400), 'opened preset labels are not bold');
    eq(openedSpeed.text, '1×', 'opening the rail does not change the displayed speed');
    eq(openedSpeed.modified, false, 'opening the rail does not mark speed as changed');
    sameJson(openedSpeed.buttons.map((button) => button.text), ['−', '1×', '1.25×', '1.5×', '1.75×', '2×', '+'], 'all seven speed actions remain available');
    sameJson(openedSpeed.railPresetOrder, ['2×', '1.75×', '1.5×', '1.25×', '1×'], 'the opened rail presents presets vertically from fastest to slowest');
    sameJson(await page.evaluate(() => window.__mock.playbackRateCalls), [], 'hover alone makes no setPlaybackRate call');
    eq((await getStorage(worker)).playbackRate, undefined, 'hover alone writes no speed preference');
    sameJson(await getCounters(page), speedCounters, 'hover expansion does not trigger the native player controls');
    await page.screenshot({ path: path.join(artifactsDir, 'speed-hover.png'), fullPage: true });

    await page.locator('#movie_player .yas-speed__preset[data-speed-value="1.5"]').click();
    await page.waitForFunction(() => window.__mock.playbackRate === 1.5);
    await waitForStorage(worker, { playbackRate: 1.5 });
    let chosenSpeed = await speedInfo(page);
    eq(chosenSpeed.text, '1.5×', 'clicking the 1.5 segment updates the compact value');
    eq(chosenSpeed.modified, true, 'non-default speed is marked as changed');
    eq(chosenSpeed.open, true, 'the rail remains open while the pointer stays on it after choosing');
    eq(chosenSpeed.expanded, true, 'the expanded aria state remains true after choosing');
    eq(chosenSpeed.toggleValueFontSize, 18, 'the current number remains enlarged while the preset rail is open');
    eq(chosenSpeed.toggleValueFontWeight, 400, 'a modified speed keeps the regular timer-like weight');
    includes(chosenSpeed.toggleValueColor, '255, 255, 255', 'a modified speed stays neutral instead of turning pink');
    eq(chosenSpeed.toggleValueColor, initialSpeed.toggleValueColor, 'choosing 1.5× does not recolor the current number');
    eq(chosenSpeed.toggleBackground, 'rgba(0, 0, 0, 0)', 'the open current number has no halo or filled highlight behind it');
    eq(chosenSpeed.presetFontSize, 18, 'the selected preset keeps the larger menu type');
    sameJson(chosenSpeed.buttons.filter((button) => button.pressed).map((button) => button.value), ['1.5'], 'exactly the 1.5× preset is shown as active');
    eq(chosenSpeed.buttons.find((button) => button.action === 'preset' && button.pressed).fontWeight, 400, 'the selected preset is highlighted without bold text');
    eq(chosenSpeed.toggleLabel, 'Playback speed 1.5×. Choose a speed.', 'the toggle label reflects the new actual speed');
    eq(chosenSpeed.buttons.find((button) => button.action === 'minus').label, 'Decrease playback speed to 1.45×', 'minus now targets 1.45×');
    eq(chosenSpeed.buttons.find((button) => button.action === 'plus').label, 'Increase playback speed to 1.55×', 'plus now targets 1.55×');
    eq(await page.evaluate(() => window.__mock.playbackRate), 1.5, 'the player itself is actually playing at 1.5×');
    sameJson(await page.evaluate(() => window.__mock.playbackRateCalls), [1.5], 'setPlaybackRate received 1.5 exactly once');
    eq(await getActiveId(page), 'en-US.4', 'changing speed does not change the active audio track');
    sameJson(await getSetCalls(page), [], 'changing speed makes no setAudioTrack call');
    eq((await getStorage(worker)).preferredLanguage, 'uk', 'the preferred-language preference is untouched by speed');
    eq((await getStorage(worker)).autoEnable, false, 'the autoplay setting is untouched by speed');
    eq((await getStorage(worker)).showFlags, true, 'the marker-style setting is untouched by speed');
    eq((await getStorage(worker)).uiLanguage, 'en', 'the interface-language setting is untouched by speed');
    sameJson(await getCounters(page), speedCounters, 'choosing a speed segment does not trigger native click handlers');

    await page.locator('#movie_player .yas-speed__step--plus').click();
    await page.waitForFunction(() => window.__mock.playbackRate === 1.55);
    await waitForStorage(worker, { playbackRate: 1.55 });
    let fineSpeed = await waitForSpeedClosed(page);
    await delay(180);
    fineSpeed = await speedInfo(page);
    eq(fineSpeed.open, false, 'moving from the vertical presets to plus closes the accordion automatically');
    eq(fineSpeed.text, '1.55×', 'plus moves from 1.5× to 1.55× in a 0.05 step');
    eq(fineSpeed.buttons.filter((button) => button.pressed).length, 0, 'a non-preset fine speed highlights no preset segment');
    eq(fineSpeed.toggleLabel, 'Playback speed 1.55×. Choose a speed.', 'the compact label shows the fine value with two decimals');
    eq(fineSpeed.buttons.find((button) => button.action === 'minus').label, 'Decrease playback speed to 1.5×', 'minus from 1.55× targets 1.5×');
    eq(fineSpeed.buttons.find((button) => button.action === 'plus').label, 'Increase playback speed to 1.6×', 'plus from 1.55× targets 1.6×');
    ok(fineSpeed.buttons.find((button) => button.action === 'plus').scale > 1.3, 'plus is enlarged while the pointer stays on it');
    eq(fineSpeed.buttons.find((button) => button.action === 'plus').backgroundColor, 'rgba(0, 0, 0, 0)', 'the enlarged inline plus has no halo or background');
    eq(fineSpeed.toggleValueFontSize, 14, 'the number returns to its optically matched resting size once the accordion closes');
    eq(fineSpeed.toggleValueFontWeight, 400, 'the fine-step number keeps the regular weight');
    eq(fineSpeed.toggleValueColor, 'rgba(255, 255, 255, 0.9)', 'a modified speed between presets stays neutral, not pink');
    eq(fineSpeed.railVisibility, 'hidden', 'the preset rail stays closed while fine steps are used');
    await delay(180);
    await page.screenshot({ path: path.join(artifactsDir, 'speed-inline-plus.png'), fullPage: true });
    sameJson(await page.evaluate(() => window.__mock.playbackRateCalls), [1.5, 1.55], 'plus sent the 1.55 rate to the player');

    await page.locator('#movie_player .yas-speed__step--minus').click();
    await page.waitForFunction(() => window.__mock.playbackRate === 1.5);
    await waitForStorage(worker, { playbackRate: 1.5 });
    await delay(220);
    fineSpeed = await speedInfo(page);
    eq(fineSpeed.open, false, 'minus also changes speed without opening the accordion');
    eq(fineSpeed.text, '1.5×', 'minus returns from 1.55× to 1.5× in a 0.05 step');
    ok(fineSpeed.buttons.find((button) => button.action === 'minus').scale > 1.3, 'minus grows under the pointer on hover');
    ok(fineSpeed.buttons.find((button) => button.action === 'plus').scale <= 1.01, 'plus returns to normal size when the pointer leaves it');
    sameJson(fineSpeed.buttons.filter((button) => button.pressed).map((button) => button.value), ['1.5'], 'the preset segment lights up again when the fine value lands on it');
    sameJson(await page.evaluate(() => window.__mock.playbackRateCalls), [1.5, 1.55, 1.5], 'minus sent the 1.5 rate to the player');

    await page.locator('#movie_player .yas-speed__toggle').hover();
    await waitForSpeedOpen(page);
    await page.locator('#movie_player .yas-speed__preset[data-speed-value="2"]').click();
    await page.waitForFunction(() => window.__mock.playbackRate === 2);
    await waitForStorage(worker, { playbackRate: 2 });
    let maxSpeed = await speedInfo(page);
    eq(maxSpeed.text, '2×', 'the 2 segment reaches 2×');
    eq(maxSpeed.buttons.find((button) => button.action === 'plus').disabled, true, 'plus is disabled at the 2× upper bound');
    eq(maxSpeed.buttons.find((button) => button.action === 'minus').disabled, false, 'minus stays enabled at 2×');
    eq(maxSpeed.buttons.find((button) => button.action === 'minus').label, 'Decrease playback speed to 1.95×', 'minus from the upper bound steps to 1.95×');
    eq(maxSpeed.buttons.find((button) => button.action === 'plus').label, 'Increase playback speed to 2×', 'the disabled plus remains clamped at 2×');
    sameJson(maxSpeed.buttons.filter((button) => button.pressed).map((button) => button.value), ['2'], 'the 2× preset is the active segment');
    const callsAtMax = await page.evaluate(() => window.__mock.playbackRateCalls);
    await page.locator('#movie_player .yas-speed__step--plus').evaluate((button) => button.click());
    await delay(120);
    eq(await page.evaluate(() => window.__mock.playbackRate), 2, 'attempting to exceed the maximum leaves playback at 2×');
    sameJson(await page.evaluate(() => window.__mock.playbackRateCalls), callsAtMax, 'disabled plus makes no player call at the upper bound');

    await page.evaluate(() => window.__mock.setNativePlaybackRate(1.25));
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-speed__value')?.textContent === '1.25×');
    let nativeSpeed = await speedInfo(page);
    eq(nativeSpeed.text, '1.25×', 'a native YouTube speed change updates the compact number');
    sameJson(nativeSpeed.buttons.filter((button) => button.pressed).map((button) => button.value), ['1.25'], 'the native 1.25× speed highlights the matching segment');
    eq(nativeSpeed.modified, true, 'native non-default speed is shown as modified');
    sameJson(await page.evaluate(() => window.__mock.playbackRateCalls), callsAtMax, 'mirroring a native change does not call setPlaybackRate');
    eq((await getStorage(worker)).playbackRate, 2, 'native playback changes are mirrored without overwriting the speed saved through the extension');

    await page.locator('#movie_player .yas-speed__step--plus').click();
    await page.waitForFunction(() => window.__mock.playbackRate === 1.3);
    await waitForStorage(worker, { playbackRate: 1.3 });
    await waitForSpeedClosed(page);
    let afterNative = await speedInfo(page);
    eq(afterNative.text, '1.3×', 'plus after a native 1.25× change starts from the actual value and reaches 1.3×');
    sameJson(afterNative.buttons.filter((button) => button.pressed), [], '1.3× matches none of the five preset segments');
    sameJson(await page.evaluate(() => window.__mock.playbackRateCalls), [...callsAtMax, 1.3], 'the fine step after a native change sends the expected rate');

    await page.locator('#movie_player .yas-speed__toggle').hover();
    await waitForSpeedOpen(page);
    await page.locator('#movie_player .yas-speed__preset[data-speed-value="1.5"]').click();
    await page.waitForFunction(() => window.__mock.playbackRate === 1.5);
    await waitForStorage(worker, { playbackRate: 1.5 });
    let rememberedSpeed = await speedInfo(page);
    eq(rememberedSpeed.text, '1.5×', 'final remembered speed in the first tab is 1.5×');
    await delay(180);
    await page.screenshot({ path: path.join(artifactsDir, 'speed-chosen.png'), fullPage: true });

    await page.mouse.move(520, 70);
    let autoClosed = await waitForSpeedClosed(page);
    eq(autoClosed.open, false, 'the rail closes automatically after the pointer leaves');
    eq(autoClosed.expanded, false, 'the toggle reports collapsed after pointer leave');
    eq(autoClosed.railVisibility, 'hidden', 'the closed rail becomes hidden again');
    eq(autoClosed.railLayoutWidth, 96, 'the closed rail keeps its vertical layout but is hidden from the pointer');
    eq(autoClosed.text, '1.5×', 'collapsing keeps the chosen 1.5× number visible');
    eq(autoClosed.modified, true, 'the selected non-default speed stays highlighted after collapse');

    await page.locator('#movie_player .yas-speed__toggle').hover();
    await waitForSpeedOpen(page);
    await page.locator('#movie_player .yas-speed__toggle').click();
    await page.mouse.move(520, 70);
    await delay(330);
    let pinnedSpeed = await speedInfo(page);
    eq(pinnedSpeed.open, true, 'clicking the compact speed number pins the rail open on pointer leave');
    eq(pinnedSpeed.railVisibility, 'visible', 'the pinned rail remains visible away from the control');
    await page.locator('.mock-meta h1').click();
    let outsideClosed = await waitForSpeedClosed(page);
    eq(outsideClosed.open, false, 'clicking outside dismisses a pinned speed rail');

    await page.locator('#movie_player .yas-speed__toggle').focus();
    await page.keyboard.press('Enter');
    let keyboardOpened = await waitForSpeedOpen(page);
    eq(keyboardOpened.open, true, 'Enter on the focused speed toggle opens the rail without a mouse');
    await delay(300);
    eq((await speedInfo(page)).open, true, 'the keyboard-opened rail stays open without hover');
    await page.keyboard.press('Escape');
    let escapedSpeed = await waitForSpeedClosed(page);
    eq(escapedSpeed.open, false, 'Escape closes the keyboard-opened speed rail');
    eq(await page.evaluate(() => document.activeElement?.classList.contains('yas-speed__toggle')), true, 'Escape returns focus to the compact speed toggle');

    await worker.evaluate(async () => chrome.storage.local.set({ uiLanguage: 'ru' }));
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-speed__toggle')?.getAttribute('aria-label') === 'Скорость воспроизведения 1.5×. Выберите скорость.');
    const ruSpeed = await speedInfo(page);
    eq(ruSpeed.toggleLabel, 'Скорость воспроизведения 1.5×. Выберите скорость.', 'the speed toggle label follows the Russian interface');
    eq(ruSpeed.railLabel, 'Скорость воспроизведения', 'the speed rail group name is Russian');
    eq(ruSpeed.buttons.find((button) => button.action === 'minus').label, 'Снизить скорость воспроизведения до 1.45×', 'minus aria-label is Russian and names the target');
    eq((await buttonInfo(page)).armLabel, 'Элементы управления воспроизведением YouTube', 'the parent control group label now reflects audio and speed controls');
    await worker.evaluate(async () => chrome.storage.local.set({ uiLanguage: 'en' }));
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-speed__toggle')?.getAttribute('aria-label') === 'Playback speed 1.5×. Choose a speed.');
    eq((await speedInfo(page)).railLabel, 'Playback speed', 'the speed labels return to English with the interface');

    await page.evaluate(() => window.__mock.navigate('speed-next', window.__mock.DEFAULT_TRACKS, 'en-US.4'));
    await page.waitForFunction(() => window.__mock.videoId === 'speed-next' && window.__mock.playbackRate === 1.5);
    await page.waitForFunction(() => document.querySelector('#movie_player .yas-speed__value')?.textContent === '1.5×');
    const nextVideoSpeed = await speedInfo(page);
    eq(nextVideoSpeed.text, '1.5×', 'the next video in the same tab restores the remembered 1.5× speed');
    eq(nextVideoSpeed.open, false, 'the speed rail stays collapsed on the next video');
    sameJson(await page.evaluate(() => window.__mock.playbackRateCalls), [1.5], 'the saved speed is applied once after the mock player resets the new video to 1×');
    eq(await getActiveId(page), 'en-US.4', 'applying remembered speed on the next video does not switch audio');
    eq((await getStorage(worker)).playbackRate, 1.5, 'storage still holds the chosen speed after navigation');

    const speedTab = await context.newPage();
    attachErrors(speedTab, newTabErrors, 'speed new tab');
    await speedTab.setViewportSize({ width: 1280, height: 880 });
    await speedTab.goto('https://www.youtube.com/watch?v=speed-brand-new-tab', { waitUntil: 'load' });
    await speedTab.waitForFunction(() => window.__mock && window.__mock.playbackRate === 1.5, null, { timeout: 8000 });
    await speedTab.waitForFunction(() => document.querySelector('#movie_player .yas-speed__value')?.textContent === '1.5×', null, { timeout: 8000 });
    const speedInNewTab = await speedInfo(speedTab);
    eq(speedInNewTab.text, '1.5×', 'a brand-new tab opens with the remembered speed already applied');
    eq(speedInNewTab.open, false, 'the new tab shows only the compact collapsed speed control');
    eq(speedInNewTab.modified, true, 'the remembered non-default speed is visible as modified in the new tab');
    sameJson(await speedTab.evaluate(() => window.__mock.playbackRateCalls), [1.5], 'the brand-new tab calls setPlaybackRate once with the remembered speed');
    eq(await getActiveId(speedTab), 'en-US.4', 'the remembered speed does not change audio or enable translation by itself');
    await speedTab.close();
    await page.bringToFront();

    ok(pageErrors.length === 0, `main mock YouTube tab has no console errors${pageErrors.length ? ': ' + pageErrors.join(' | ') : ''}`);
    ok(newTabErrors.length === 0, `new mock YouTube tab has no console errors${newTabErrors.length ? ': ' + newTabErrors.join(' | ') : ''}`);
    console.log(`\nDONE: ${passed} checks passed.`);
  } catch (error) {
    failure = error;
    console.error(`\n${error.stack || error.message}`);
    if (pageErrors.length) console.error('Main tab errors:', pageErrors.join('\n'));
    if (newTabErrors.length) console.error('New tab errors:', newTabErrors.join('\n'));
    if (popupErrors.length) console.error('Popup errors:', popupErrors.join('\n'));
    if (page && !page.isClosed()) {
      try { await page.screenshot({ path: path.join(artifactsDir, 'failure-page.png'), fullPage: true }); } catch (_) {}
    }
    if (popup && !popup.isClosed()) {
      try { await popup.locator('body').screenshot({ path: path.join(artifactsDir, 'failure-popup.png') }); } catch (_) {}
    }
    process.exitCode = 1;
  } finally {
    if (popup && !popup.isClosed()) await popup.close().catch(() => {});
    if (context) await context.close().catch(() => {});
    try { fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) {}
  }
  if (failure) process.exitCode = 1;
}

main();

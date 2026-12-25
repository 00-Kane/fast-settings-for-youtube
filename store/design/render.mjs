// Rebuild the Chrome Web Store images from the reviewed product screenshots.
// Usage: node store/design/render.mjs
import { chromium } from 'playwright-core';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const storeDir = path.resolve(here, '..');

function findChromium() {
  if (process.env.YT_AUDIO_TEST_EXECUTABLE) return process.env.YT_AUDIO_TEST_EXECUTABLE;
  const cache = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'ms-playwright');
  try {
    const revisions = fsSync.readdirSync(cache).filter((name) => /^chromium-\d+$/.test(name)).sort().reverse();
    for (const revision of revisions) {
      const executable = path.join(cache, revision, 'chrome-win64', 'chrome.exe');
      if (fsSync.existsSync(executable)) return executable;
    }
  } catch (_) {}
  return undefined;
}

const launchOptions = { headless: true };
const localChromium = findChromium();
if (localChromium) launchOptions.executablePath = localChromium;
const root = path.dirname(storeDir);
const context = await chromium.launchPersistentContext('', {
  ...launchOptions, deviceScaleFactor: 2, viewport: { width: 1280, height: 960 },
  args: ['--disable-extensions-except=' + root, '--load-extension=' + root],
});
const { default: i18n } = await import('../../shared/i18n.js');
const browser = await chromium.launch(launchOptions);
try {
  const mock = await fs.readFile(path.join(root, 'tests/fixtures/mock-youtube.html'), 'utf8');
  await context.route('https://www.youtube.com/**', route => route.fulfill({ contentType: 'text/html', body: mock }));
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const demo = context.pages()[0];
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  await page.goto(pathToFileURL(path.join(here, 'screenshots.html')).href);
  for (const { code } of i18n.UI_LANGUAGES) {
    const t = key => i18n.translate(code, key);
    const audio = code === 'en' ? 'ru' : code;
    await worker.evaluate(prefs => chrome.storage.local.set(prefs), {
      uiLanguage: code, preferredLanguage: audio, playbackRate: 1.75, autoEnable: false,
    });
    await demo.goto('https://www.youtube.com/watch?v=demo-' + code);
    if (code === 'ar') {
      await demo.evaluate(() => window.__mock.setTracks([
        ...window.__mock.DEFAULT_TRACKS.slice(0, 7), { id: 'ar.3', name: 'Arabic', isAutoDubbed: true },
      ]));
    }
    await demo.locator('.yas-control[data-yas-state="available"]').waitFor({ timeout: 6000 });
    const player = demo.locator('#movie_player');
    await demo.addStyleTag({content: `
      .mock-scene__sub, .mock-scene__kicker {display:none}
      .ytp-chrome-bottom {padding-bottom:12px}
      .mock-scene {padding: 11% 5% 0; background: radial-gradient(ellipse at 22% 25%, #66263b, transparent 54%), radial-gradient(ellipse at 76% 100%, #623716, transparent 58%), #13141c}
      .mock-scene__title {max-width: none; font: 600 78px/1.1 "Segoe UI", Arial, sans-serif; letter-spacing:-.035em}
      .mock-scene__title::before {content: 'EN   ↔   '; color:#ff899e}
    `});
    await demo.locator('.mock-scene__title').evaluate((node, text) => node.textContent = text, audio.toUpperCase());
    await demo.waitForTimeout(260);
    const image = async clip => 'data:image/png;base64,' + (await demo.screenshot({clip})).toString('base64');
    const box = await player.boundingBox();
    const frame = await image(box);
    const rail = await demo.locator('.yas-rail').boundingBox();
    if (code === 'en') {
      await demo.locator('.yas-btn').click();
      await demo.locator('.yas-control[data-yas-state="active"]').waitFor();
      await demo.mouse.move(10, 10);
      await demo.addStyleTag({content: '.yas-rail { background:#000 }'});
      await demo.locator('.yas-rail').screenshot({path:path.join(here,'promo-widget.png')});
      await demo.locator('.yas-btn').click();
      await demo.locator('.yas-control[data-yas-state="available"]').waitFor();
      await demo.waitForTimeout(1900);
    }
    await demo.locator('.mock-scene__title').evaluate(node => node.hidden = true);
    await demo.locator('.yas-settings').click();
    await demo.locator('.yas-panel[lang="' + code + '"]').waitFor();
    const panel = await demo.locator('.yas-panel').boundingBox();
    const crop = await image({x:box.x+box.width-526, y:panel.y-16, width:526, height:box.y+box.height-panel.y+16});
    await page.evaluate(async ({code, heading, title, hint, original, audio, frame, crop, rail, box}) => {
      const get = s => document.querySelector(s);
      document.documentElement.lang = code;
      get('#shot-controls h1').textContent = heading;
      get('#shot-tracks h1').textContent = title;
      get('#shot-tracks p').textContent = hint;
      get('.switch span').textContent = original;
      get('.switch span:last-child').textContent = audio;
      for (const selector of ['#shot-controls h1','#shot-tracks section']) get(selector).dir = code === 'ar' ? 'rtl' : 'ltr';
      get('.player img').src = frame;
      get('.tracks').src = crop;
      const scale = get('.player').clientWidth / box.width;
      Object.assign(get('.mark').style, {
        width: (rail.width*scale+14)+'px', height: (rail.height*scale+16)+'px',
        right: ((box.x+box.width-rail.x-rail.width)*scale-7)+'px',
        bottom: ((box.y+box.height-rail.y-rail.height)*scale-8)+'px',
      });
      await Promise.all([...document.images].map(img => img.decode()));
      await document.fonts.ready;
    }, {code, heading:t('popup.simple.title'), title:t('page.panel.title.languages'), hint:t('popup.guide.hint'),
      original:t('page.track.originalTag'), audio:audio.toUpperCase(), frame, crop, rail, box});
    const targetDir = path.join(storeDir, 'screenshots', code === 'en' ? '' : code);
    await fs.mkdir(targetDir, {recursive:true});
    for (const [id, filename] of [['shot-controls','01-controls-in-player.png'],['shot-tracks','02-audio-tracks.png']]) {
      await page.locator('#'+id).screenshot({path:path.join(targetDir,filename)});
    }
    console.log('Ready:', code);
  }
  await page.reload();
  await page.locator('#promo-small').screenshot({ path: path.join(storeDir, 'promo-small-440x280.png') });
} finally {
  await context.close();
  await browser.close();
}

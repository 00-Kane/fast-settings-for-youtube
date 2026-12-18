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

const outputs = [
  { id: 'shot-one-click', file: 'screenshots/01-one-click.png' },
  { id: 'shot-real-tracks', file: 'screenshots/02-real-tracks.png' },
  { id: 'shot-languages', file: 'screenshots/03-seven-languages.png' },
  { id: 'promo-small', file: 'promo-small-440x280.png' },
];

const launchOptions = { headless: true };
const localChromium = findChromium();
if (localChromium) launchOptions.executablePath = localChromium;
const browser = await chromium.launch(launchOptions);
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(path.join(here, 'screenshots.html')).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  for (const { id, file } of outputs) {
    const target = path.join(storeDir, file);
    await fs.mkdir(path.dirname(target), { recursive: true });
    const image = await page.locator('#' + id).screenshot({ type: 'png' });
    await fs.writeFile(target, image);
    console.log(`Rendered ${file}: ${image.readUInt32BE(16)}x${image.readUInt32BE(20)} (${image.length} bytes)`);
  }
} finally {
  await browser.close();
}

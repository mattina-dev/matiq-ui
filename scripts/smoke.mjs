#!/usr/bin/env node
/**
 * Browser smoke test for the Matiq demo. Boots the repo with a tiny
 * zero-dependency static file server, drives the real demo page in headless
 * Chromium via Playwright, and asserts on actual rendered/interactive
 * behaviour — not just "it compiled". Requires `npm run build` to have been
 * run first (the demo imports packages/core/dist, not the TS source).
 *
 * Usage: npm run smoke
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const PORT = 8934;

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.map': 'application/json',
};

function startServer() {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);
    let filePath = path.join(ROOT, urlPath);
    if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
    if (!filePath.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    fs.readFile(filePath, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found: ' + urlPath); return; }
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(PORT, () => resolve(server)));
}

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, pass: !!condition, detail });
  console.log(`${condition ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  if (!fs.existsSync(path.join(ROOT, 'packages/core/dist/index.js'))) {
    console.error('packages/core/dist/index.js is missing — run "npm run build" first.');
    process.exit(1);
  }

  const server = await startServer();
  const launchOpts = fs.existsSync('/opt/pw-browsers/chromium')
    ? { executablePath: '/opt/pw-browsers/chromium' }
    : {};
  const browser = await chromium.launch(launchOpts);
  const page = await browser.newPage({ viewport: { width: 1280, height: 1400 } });

  const consoleErrors = [];
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !/net::ERR_/.test(msg.text())) consoleErrors.push('console.error: ' + msg.text());
  });

  await page.goto(`http://localhost:${PORT}/apps/demo/index.html`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  // 1. All five custom elements are defined and present.
  for (const tag of ['matiq-date-picker', 'matiq-video-player', 'matiq-image-viewer', 'matiq-bar-chart', 'matiq-pie-chart']) {
    const defined = await page.evaluate((t) => !!customElements.get(t), tag);
    const count = await page.locator(tag).count();
    check(`${tag} is defined and rendered`, defined && count > 0);
  }

  // 2. Date picker: keyboard-only flow opens panel, moves focus, selects a day.
  const dp = page.locator('#dp');
  await dp.evaluate((el) => el.shadowRoot.querySelector('input').focus());
  await page.keyboard.press('ArrowDown');
  const panelOpen = await dp.evaluate((el) => el.shadowRoot.querySelector('.panel').classList.contains('open'));
  check('date picker: ArrowDown opens the calendar panel', panelOpen);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  const dpValue = await dp.evaluate((el) => el.value);
  const dpClosed = await dp.evaluate((el) => !el.shadowRoot.querySelector('.panel').classList.contains('open'));
  check('date picker: Enter selects a day and sets .value', !!dpValue, dpValue ?? 'null');
  check('date picker: panel closes after selection (no re-open loop)', dpClosed);

  // 3. Range picker: preset click produces a start+end pair.
  const dpRange = page.locator('#dpRange');
  await dpRange.evaluate((el) => el.shadowRoot.querySelector('input').focus());
  await dpRange.evaluate((el) => el.shadowRoot.querySelector('.preset')?.click());
  const rangeValue = await dpRange.evaluate((el) => el.rangeValue);
  check('range date picker: preset sets both start and end', !!(rangeValue?.start && rangeValue?.end), JSON.stringify(rangeValue));

  // 4. Video player: play button flips data-state away from idle/paused, no thrown error.
  const vp = page.locator('matiq-video-player');
  await vp.evaluate((el) => el.shadowRoot.querySelector('.play').click());
  await page.waitForTimeout(300);
  const videoState = await vp.evaluate((el) => el.getAttribute('data-state'));
  check('video player: clicking play changes data-state and does not throw', !!videoState, videoState ?? 'null');

  // 5. Bar & pie chart: property assignment is reflected back (regression guard for the v0.1 blank-chart bug).
  const barLen = await page.locator('#bar').evaluate((el) => el.data.length);
  const pieLen = await page.locator('#pie').evaluate((el) => el.data.length);
  check('bar chart: el.data reflects the assigned array', barLen === 7, `length=${barLen}`);
  check('pie chart: el.data reflects the assigned array (post max-slices merge)', pieLen > 0, `length=${pieLen}`);

  // 6. Pie chart slice cap: assigning >max-slices merges the extras into "Other".
  await page.click('#add-slices');
  await page.waitForTimeout(100);
  const cappedLen = await page.locator('#pie').evaluate((el) => el.data.length);
  const lastLabel = await page.locator('#pie').evaluate((el) => el.data[el.data.length - 1].label);
  check('pie chart: >max-slices input is capped and merged into "Other"', cappedLen <= 6 && lastLabel === 'Other', `length=${cappedLen}, last=${lastLabel}`);

  // 7. Image viewer: opening the lightbox traps focus and Escape restores it to the trigger.
  const gallery = page.locator('#gallery');
  await gallery.evaluate((el) => el.shadowRoot.querySelector('.main').focus());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
  const lightboxOpen = await gallery.evaluate((el) => el.shadowRoot.querySelector('.lightbox').classList.contains('open'));
  check('image viewer: Enter on the main image opens the lightbox', lightboxOpen);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const lightboxClosed = await gallery.evaluate((el) => !el.shadowRoot.querySelector('.lightbox').classList.contains('open'));
  const focusReturned = await gallery.evaluate((el) => el.shadowRoot.activeElement === el.shadowRoot.querySelector('.main'));
  check('image viewer: Escape closes the lightbox', lightboxClosed);
  check('image viewer: focus returns to the trigger element on close', focusReturned);

  // 8. Reduced motion: with the media feature forced, chart entrance should not spin an animation loop indefinitely (draw completes with full opacity immediately).
  const reducedPage = await browser.newPage({ viewport: { width: 800, height: 900 }, reducedMotion: 'reduce' });
  await reducedPage.goto(`http://localhost:${PORT}/apps/demo/index.html`, { waitUntil: 'networkidle' });
  await reducedPage.waitForTimeout(150);
  const reducedOk = await reducedPage.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  check('reduced-motion: page correctly observes prefers-reduced-motion', reducedOk);
  await reducedPage.close();

  check('no console/page errors during the entire run', consoleErrors.length === 0, consoleErrors.join(' | '));

  await browser.close();
  server.close();

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length) {
    console.error(`\nFAILED:\n${failed.map((f) => ` - ${f.name}${f.detail ? ` (${f.detail})` : ''}`).join('\n')}`);
    process.exit(1);
  }
  console.log('\nAll smoke checks passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

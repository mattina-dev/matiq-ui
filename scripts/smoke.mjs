#!/usr/bin/env node
/**
 * Browser smoke test for the Matiq demo.
 *
 * Boots the repository with a tiny zero-dependency static server, drives the
 * real demo page in headless Chromium via Playwright, and asserts on actual
 * rendered and interactive behaviour — layout, native focus, real keyboard
 * handling and real canvas painting — none of which jsdom can model.
 *
 * The run is deliberately offline: every request to a host other than the
 * local server is blocked, so the result never depends on network
 * availability or on a third party staying up. The demo's own assets are
 * generated locally for the same reason; the sample video is remote and is
 * expected to fail, which doubles as a check that an unplayable source
 * degrades to the error state rather than breaking the page.
 *
 * Requires `npm run build` first — the demo imports packages/core/dist.
 *
 * Usage: npm run smoke
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const PORT = Number(process.env.MATIQ_SMOKE_PORT ?? 8934);
const ORIGIN = `http://localhost:${PORT}`;

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.map': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webm': 'video/webm', '.mp4': 'video/mp4', '.vtt': 'text/vtt',
};

function startServer() {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);
    let filePath = path.join(ROOT, urlPath);
    if (urlPath.endsWith('/')) filePath = path.join(filePath, 'index.html');
    if (!path.resolve(filePath).startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    fs.readFile(filePath, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found: ' + urlPath); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(PORT, () => resolve(server)));
}

/**
 * Prefers Playwright's own Chromium, then an explicit override, then a
 * locally installed Chrome. The last fallback matters where the Playwright
 * browser CDN is unreachable, which would otherwise make the suite
 * unrunnable rather than merely slower to set up.
 */
async function launchBrowser() {
  const attempts = [];
  if (process.env.MATIQ_SMOKE_BROWSER) {
    attempts.push({ label: 'MATIQ_SMOKE_BROWSER', options: { executablePath: process.env.MATIQ_SMOKE_BROWSER } });
  }
  if (fs.existsSync('/opt/pw-browsers/chromium')) {
    attempts.push({ label: 'preinstalled chromium', options: { executablePath: '/opt/pw-browsers/chromium' } });
  }
  attempts.push({ label: 'bundled chromium', options: {} });
  attempts.push({ label: 'system chrome', options: { channel: 'chrome' } });

  const failures = [];
  for (const attempt of attempts) {
    try {
      const browser = await chromium.launch(attempt.options);
      if (attempt.label !== 'bundled chromium') console.log('(using ' + attempt.label + ')\n');
      return browser;
    } catch (err) {
      failures.push(attempt.label + ': ' + err.message.split('\n')[0]);
    }
  }
  console.error('No usable browser. Tried:\n' + failures.map((f) => ' - ' + f).join('\n')
    + '\n\nRun "npx playwright install chromium", or set MATIQ_SMOKE_BROWSER to a Chromium binary.');
  process.exit(1);
}

/**
 * Whether the page can actually be scrolled sideways.
 *
 * Comparing scrollWidth to clientWidth is not a reliable signal: an element
 * with `overflow-x: auto` (the code samples on this page) inflates the root
 * scrollWidth even though the document itself does not scroll. Ask the
 * browser to scroll instead, and see whether it moves.
 */
async function scrollsHorizontally(page) {
  return page.evaluate(() => {
    const before = window.scrollX;
    window.scrollTo(2000, window.scrollY);
    const moved = window.scrollX !== before;
    window.scrollTo(before, window.scrollY);
    return moved;
  });
}

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, pass: !!condition, detail });
  console.log(`${condition ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
}

/** Blocks every request that is not served by the local server. */
async function goOffline(page, blocked) {
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(ORIGIN) || url.startsWith('data:') || url.startsWith('blob:')) {
      return route.continue();
    }
    blocked.push(url);
    return route.abort();
  });
}

/** Console and page errors, minus the ones the offline policy causes. */
function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    // Expected consequences of running with the network blocked.
    if (/net::ERR_|Failed to load resource|ERR_FAILED/.test(text)) return;
    errors.push(`console.error: ${text}`);
  });
  return errors;
}

async function main() {
  if (!fs.existsSync(path.join(ROOT, 'packages/core/dist/index.js'))) {
    console.error('packages/core/dist/index.js is missing — run "npm run build" first.');
    process.exit(1);
  }

  const server = await startServer();
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 1400 } });

  const blocked = [];
  await goOffline(page, blocked);
  const consoleErrors = watchErrors(page);

  await page.goto(`${ORIGIN}/apps/demo/index.html`, { waitUntil: 'load' });
  await page.waitForTimeout(500);

  // ---------------------------------------------------------------- rendering

  const TAGS = [
    'matiq-date-picker', 'matiq-video-player', 'matiq-image-viewer',
    'matiq-bar-chart', 'matiq-pie-chart',
  ];
  for (const tag of TAGS) {
    const defined = await page.evaluate((t) => !!customElements.get(t), tag);
    const count = await page.locator(tag).count();
    const hasShadow = await page.locator(tag).first().evaluate((el) => !!el.shadowRoot);
    check(`${tag}: defined, present and upgraded`, defined && count > 0 && hasShadow);
  }

  check('page title identifies the project', (await page.title()).includes('Matiq'));

  // ------------------------------------------------------------ layout sanity

  for (const tag of TAGS) {
    const box = await page.locator(tag).first().boundingBox();
    check(`${tag}: occupies real space`, !!box && box.width > 20 && box.height > 20,
      box ? `${Math.round(box.width)}x${Math.round(box.height)}` : 'no box');
  }

  check('page does not scroll horizontally', !(await scrollsHorizontally(page)));

  const canvasPainted = await page.locator('#bar').evaluate((el) => {
    const c = el.shadowRoot.querySelector('canvas');
    return c.width > 0 && c.height > 0;
  });
  check('bar chart canvas has a real backing size', canvasPainted);

  // -------------------------------------------------- date picker, by keyboard

  const dp = page.locator('#dp');
  await dp.evaluate((el) => el.shadowRoot.querySelector('input').focus());
  await page.keyboard.press('ArrowDown');
  check('date picker: ArrowDown opens the calendar',
    await dp.evaluate((el) => el.shadowRoot.querySelector('.panel').classList.contains('open')));

  const focusedIso = () => dp.evaluate((el) => el.shadowRoot.activeElement?.dataset?.iso ?? null);
  const startIso = await focusedIso();
  check('date picker: focus lands on a day cell', !!startIso, startIso ?? 'none');

  await page.keyboard.press('ArrowRight');
  const afterRight = await focusedIso();
  check('date picker: ArrowRight moves one day',
    !!afterRight && (Date.parse(afterRight) - Date.parse(startIso)) === 86_400_000,
    `${startIso} -> ${afterRight}`);

  await page.keyboard.press('ArrowDown');
  const afterDown = await focusedIso();
  check('date picker: ArrowDown moves exactly one week',
    (Date.parse(afterDown) - Date.parse(afterRight)) === 7 * 86_400_000,
    `${afterRight} -> ${afterDown}`);

  await page.keyboard.press('Home');
  const afterHome = await focusedIso();
  await page.keyboard.press('End');
  const afterEnd = await focusedIso();
  // This picker disables Fridays, so End clamps to the last *selectable* day
  // of the row rather than always the seventh. Both ends must still land
  // inside one week, in order, on days the user can actually choose.
  const homeToEnd = (Date.parse(afterEnd) - Date.parse(afterHome)) / 86_400_000;
  check('date picker: Home and End stay within one selectable week',
    homeToEnd > 0 && homeToEnd <= 6,
    `${afterHome} -> ${afterEnd} (${homeToEnd}d)`);
  const endsSelectable = await dp.evaluate((el) => {
    const cells = [...el.shadowRoot.querySelectorAll('.day')];
    return [el.shadowRoot.activeElement?.dataset?.iso].every((iso) =>
      cells.some((c) => c.dataset.iso === iso && !c.disabled));
  });
  check('date picker: End lands on a selectable day', endsSelectable);

  await page.keyboard.press('Enter');
  await page.waitForTimeout(120);
  const dpValue = await dp.evaluate((el) => el.value);
  check('date picker: Enter selects the focused day', dpValue === afterEnd, `${dpValue}`);
  check('date picker: the panel closes after selection',
    await dp.evaluate((el) => !el.shadowRoot.querySelector('.panel').classList.contains('open')));

  // Native focus really returned to the input — a jsdom test cannot prove this.
  check('date picker: focus returns to the field after selection',
    await dp.evaluate((el) => el.shadowRoot.activeElement === el.shadowRoot.querySelector('input')));

  // Invalid typed input must be rejected outright.
  await dp.evaluate((el) => {
    const input = el.shadowRoot.querySelector('input');
    input.value = '2026-13-45';
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  check('date picker: an impossible typed date is rejected',
    (await dp.evaluate((el) => el.value)) === dpValue, await dp.evaluate((el) => el.value));

  // ------------------------------------------------------------- range picker

  const dpRange = page.locator('#dpRange');
  await dpRange.evaluate((el) => el.shadowRoot.querySelector('input').focus());
  check('range picker: renders two months',
    (await dpRange.evaluate((el) => el.shadowRoot.querySelectorAll('.month').length)) === 2);
  await dpRange.evaluate((el) => el.shadowRoot.querySelector('.preset')?.click());
  const rangeValue = await dpRange.evaluate((el) => el.rangeValue);
  check('range picker: a preset sets both ends',
    !!(rangeValue?.start && rangeValue?.end), JSON.stringify(rangeValue));

  // ------------------------------------------------------------- video player

  const vp = page.locator('matiq-video-player');
  await vp.evaluate((el) => el.shadowRoot.querySelector('.play').click());
  await page.waitForTimeout(400);
  const videoState = await vp.evaluate((el) => el.getAttribute('data-state'));
  check('video player: reports a playback state and does not throw', !!videoState, videoState);
  check('video player: an unreachable source degrades to the error state',
    videoState === 'error', videoState);
  check('video player: the error message is visible text, not only an icon',
    (await vp.evaluate((el) => el.shadowRoot.querySelector('.error-box .msg')?.textContent?.trim())) !== '');

  // ------------------------------------------------------------------- charts

  const barLen = await page.locator('#bar').evaluate((el) => el.data.length);
  const pieLen = await page.locator('#pie').evaluate((el) => el.data.length);
  check('bar chart: el.data reflects the assigned array', barLen === 7, `length=${barLen}`);
  check('pie chart: el.data reflects the assigned array', pieLen > 0, `length=${pieLen}`);

  const barTableRows = await page.locator('#bar').evaluate(
    (el) => el.shadowRoot.querySelectorAll('table.data-table th[scope="row"]').length);
  check('bar chart: every value is reachable as a table row', barTableRows === 7, `rows=${barTableRows}`);

  await page.locator('#bar').evaluate((el) => el.shadowRoot.querySelector('.sr-only-toggle').click());
  check('bar chart: the data table can be revealed',
    await page.locator('#bar').evaluate(
      (el) => el.shadowRoot.querySelector('table.data-table').classList.contains('visible')));

  await page.click('[data-sort="desc"]');
  await page.waitForTimeout(100);
  const sorted = await page.locator('#bar').evaluate((el) => el.data.map((d) => d.value));
  check('bar chart: sorting reorders the data',
    sorted.every((v, i) => i === 0 || sorted[i - 1] >= v), sorted.join(','));

  await page.click('#add-slices');
  await page.waitForTimeout(120);
  const cappedLen = await page.locator('#pie').evaluate((el) => el.data.length);
  const lastLabel = await page.locator('#pie').evaluate((el) => el.data.at(-1).label);
  check('pie chart: excess categories are capped and merged into "Other"',
    cappedLen <= 6 && lastLabel === 'Other', `length=${cappedLen}, last=${lastLabel}`);
  check('pie chart: a warning is shown when the data is unsuited to a pie',
    !(await page.locator('#pie').evaluate((el) => el.shadowRoot.querySelector('.warning').hidden)));

  // ------------------------------------------- image viewer, real focus & keys

  const gallery = page.locator('#gallery');
  check('image viewer: the main image actually loaded',
    await gallery.evaluate((el) => el.shadowRoot.querySelector('.main img').classList.contains('loaded')));
  check('image viewer: alt text is applied to the main image',
    (await gallery.evaluate((el) => el.shadowRoot.querySelector('.main img').alt)).length > 0);

  await gallery.evaluate((el) => el.shadowRoot.querySelector('.main').focus());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  check('image viewer: Enter opens the lightbox',
    await gallery.evaluate((el) => el.shadowRoot.querySelector('.lightbox').classList.contains('open')));
  check('image viewer: focus moves into the lightbox',
    await gallery.evaluate((el) => el.shadowRoot.activeElement?.classList.contains('lb-close')));

  // The focus trap: Tab from the last control must cycle back to the first.
  const trapped = await gallery.evaluate(async (el) => {
    const lightbox = el.shadowRoot.querySelector('.lightbox');
    const focusable = [...lightbox.querySelectorAll('button')];
    focusable.at(-1).focus();
    return { first: focusable[0].className, before: el.shadowRoot.activeElement.className };
  });
  await page.keyboard.press('Tab');
  const afterTab = await gallery.evaluate((el) => el.shadowRoot.activeElement?.className ?? '');
  check('image viewer: Tab is trapped inside the lightbox',
    afterTab === trapped.first, `${trapped.before} -> ${afterTab}`);

  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(250);
  check('image viewer: arrow keys navigate inside the lightbox',
    (await gallery.evaluate((el) => el.currentIndex)) === 1);

  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('image viewer: Escape closes the lightbox',
    await gallery.evaluate((el) => !el.shadowRoot.querySelector('.lightbox').classList.contains('open')));
  check('image viewer: focus is restored to the element that opened it',
    await gallery.evaluate((el) => el.shadowRoot.activeElement === el.shadowRoot.querySelector('.main')));
  check('image viewer: page scrolling is released on close',
    (await page.evaluate(() => document.body.style.overflow)) === '');

  // ------------------------------------------------------------------- theming

  await page.click('#theme-toggle');
  await page.waitForTimeout(150);
  check('theme toggle sets an explicit theme',
    ['dark', 'light'].includes(await page.evaluate(() => document.documentElement.getAttribute('data-matiq-theme'))));

  // -------------------------------------------------------- reduced motion run

  const reducedPage = await browser.newPage({ viewport: { width: 900, height: 1200 }, reducedMotion: 'reduce' });
  await goOffline(reducedPage, blocked);
  const reducedErrors = watchErrors(reducedPage);
  await reducedPage.goto(`${ORIGIN}/apps/demo/index.html`, { waitUntil: 'load' });
  await reducedPage.waitForTimeout(400);

  check('reduced motion: the page observes the preference',
    await reducedPage.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches));

  const reducedGallery = reducedPage.locator('#gallery');
  await reducedGallery.evaluate((el) => el.shadowRoot.querySelector('.main').focus());
  await reducedPage.keyboard.press('Enter');
  await reducedPage.waitForTimeout(150);
  check('reduced motion: the lightbox still opens',
    await reducedGallery.evaluate((el) => el.shadowRoot.querySelector('.lightbox').classList.contains('open')));
  await reducedPage.keyboard.press('Escape');
  await reducedPage.waitForTimeout(150);
  check('reduced motion: the lightbox still closes and restores focus',
    await reducedGallery.evaluate((el) => (
      !el.shadowRoot.querySelector('.lightbox').classList.contains('open')
      && el.shadowRoot.activeElement === el.shadowRoot.querySelector('.main')
    )));
  check('reduced motion: charts still render their data',
    (await reducedPage.locator('#bar').evaluate((el) => el.data.length)) === 7);
  check('reduced motion: no console or page errors', reducedErrors.length === 0, reducedErrors.join(' | '));

  // ---------------------------------------------------- narrow viewport layout

  const narrow = await browser.newPage({ viewport: { width: 380, height: 900 } });
  await goOffline(narrow, blocked);
  const narrowErrors = watchErrors(narrow);
  await narrow.goto(`${ORIGIN}/apps/demo/index.html`, { waitUntil: 'load' });
  await narrow.waitForTimeout(400);
  check('narrow viewport: the page does not scroll horizontally',
    !(await scrollsHorizontally(narrow)));

  // Every component must fit inside the viewport at phone width, including
  // the media control bar, which is the part that previously overflowed.
  const widest = await narrow.evaluate(() => {
    let max = 0; let culprit = "";
    const visit = (root, prefix) => {
      root.querySelectorAll("*").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.right > max) { max = r.right; culprit = prefix + el.tagName.toLowerCase(); }
        if (el.shadowRoot) visit(el.shadowRoot, prefix + el.tagName.toLowerCase() + " >> ");
      });
    };
    visit(document, "");
    return { max: Math.round(max), culprit, viewport: window.innerWidth };
  });
  check('narrow viewport: nothing extends past the viewport edge',
    widest.max <= widest.viewport + 1,
    `${widest.culprit} reaches ${widest.max} of ${widest.viewport}`);
  check('narrow viewport: no console or page errors', narrowErrors.length === 0, narrowErrors.join(' | '));
  await narrow.close();
  await reducedPage.close();

  // ------------------------------------------------------------------ hygiene

  check('no console or page errors during the whole run',
    consoleErrors.length === 0, consoleErrors.join(' | '));
  console.log(`\n(blocked ${blocked.length} external request(s); the run is offline by design)`);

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

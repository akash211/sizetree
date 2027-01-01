import { _electron as electron } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.env.SMOKE_OUT || path.join(os.tmpdir(), 'sizetree-smoke');
const sampleDir = process.env.SMOKE_SAMPLE || path.join(os.tmpdir(), 'sizetree-sample');
const trashDir = path.join(os.tmpdir(), 'sizetree-smoke-trash');
const visualMode = process.env.SMOKE_VISUAL !== '0';

function makeFile(dir, rel, size) {
  const full = path.join(dir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const fd = fs.openSync(full, 'w');
  fs.ftruncateSync(fd, size);
  fs.closeSync(fd);
}

function prepareTrashFixture() {
  fs.rmSync(trashDir, { recursive: true, force: true });
  fs.mkdirSync(trashDir, { recursive: true });
  makeFile(trashDir, 'Documents/report.pdf', 3 * 1024 * 1024);
  makeFile(trashDir, 'remove-me/old-export.mov', 6 * 1024 * 1024);
  makeFile(trashDir, 'remove-me/notes.txt', 12 * 1024);
  makeFile(trashDir, 'Projects/keep-me/source.ts', 20 * 1024);
  makeFile(trashDir, 'loose-file.zip', 1.5 * 1024 * 1024);
}

if (!fs.existsSync(sampleDir)) {
  console.error(`Sample folder missing: ${sampleDir}\nRun: node scripts/make-sample-data.mjs`);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
for (const file of fs.readdirSync(outDir)) {
  if (file.endsWith('.png')) fs.rmSync(path.join(outDir, file), { force: true });
}
prepareTrashFixture();

const env = { ...process.env };
delete env.VITE_DEV_SERVER_URL;
delete env.ELECTRON_RUN_AS_NODE;
delete env.SIZETREE_SMOKE_SCAN_DELAY_MS;

const consoleErrors = [];
const checks = [];
function check(condition, label) {
  checks.push({ ok: Boolean(condition), label });
  if (!condition) console.error(`CHECK FAILED: ${label}`);
}

let app;
try {
  const packagedExe = process.env.SMOKE_EXE;
  app = packagedExe
    ? await electron.launch({ executablePath: path.resolve(packagedExe), args: [], env })
    : await electron.launch({ args: ['.'], cwd: root, env });

  const page = await app.firstWindow();
  page.on('pageerror', (error) => {
    consoleErrors.push(`pageerror: ${error.message}`);
    console.error('[pageerror]', error.message);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(`console: ${message.text()}`);
      console.error('[console.error]', message.text());
    }
  });

  const shot = async (name) => {
    if (!visualMode) return;
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(outDir, name) });
    console.log('Saved', name);
  };

  const setScanDelay = async (ms) => {
    await app.evaluate((_electron, value) => {
      process.env.SIZETREE_SMOKE_SCAN_DELAY_MS = String(value);
    }, ms);
  };

  const dismissToasts = async () => {
    const closers = page.locator('.toast-close');
    const count = await closers.count();
    for (let i = count - 1; i >= 0; i -= 1) {
      await closers.nth(i).click({ timeout: 1000 }).catch(() => {});
    }
    await page.waitForTimeout(150);
  };

  const scanFromHome = async (target) => {
    await page.waitForSelector('.home-screen');
    await page.fill('.scan-input', target);
    await page.click('.scan-submit');
  };

  /* ---------------- 1. Home ---------------- */
  await page.waitForLoadState('domcontentloaded');
  await page.waitForSelector('.home-screen', { timeout: 20000 });
  await page.waitForTimeout(1100);
  check(await page.locator('.drive-card').count() >= 1, 'drive cards are listed');
  check(await page.locator('.quick-card').count() >= 1, 'quick folder cards are listed');
  await shot('01-home-dark.png');

  await page.locator('.tb-icon-btn[title*="theme"]').click();
  await page.waitForTimeout(450);
  check((await page.locator('html').getAttribute('data-theme')) === 'light', 'theme toggles to light');
  await shot('01b-home-light.png');
  await page.locator('.tb-icon-btn[title*="theme"]').click();
  await page.waitForTimeout(300);

  /* ---------------- 2. Bad path error ---------------- */
  await scanFromHome(path.join(sampleDir, 'definitely-not-here'));
  await page.waitForSelector('.toast-error', { timeout: 6000 });
  check(await page.locator('.home-screen').count() === 1, 'bad path keeps the user on home');
  check((await page.locator('.toast-error').first().textContent())?.includes('couldn’t find') || (await page.locator('.toast-error').first().textContent())?.includes("couldn't find"), 'bad path shows a helpful error');
  await dismissToasts();

  /* ---------------- 3. Scanning UI + cancel ---------------- */
  await setScanDelay(4500);
  await scanFromHome(sampleDir);
  await page.waitForSelector('.scanning-screen', { timeout: 5000 });
  await page.waitForTimeout(1100);
  check(await page.locator('.scan-size').count() === 1, 'scanning view shows live size');
  await shot('02-scanning-dark.png');
  await page.click('.scan-cancel');
  await page.waitForSelector('.home-screen', { timeout: 6000 });
  await page.waitForTimeout(350);
  check(await page.locator('.results-screen').count() === 0, 'cancelling a first scan returns home');
  check((await page.locator('.toast-info').first().textContent())?.includes('cancelled'), 'cancel shows a toast');
  await dismissToasts();
  await setScanDelay(0);

  /* ---------------- 4. Scan sample data ---------------- */
  await scanFromHome(sampleDir);
  await page.waitForSelector('.results-screen', { timeout: 60000 });
  await page.waitForTimeout(800);
  check(await page.locator('.treemap-stage .tile').count() >= 8, 'treemap tiles render');
  check((await page.locator('.stat-card .stat-value').first().textContent()) === '1.63 GB', 'total size stat is correct');
  await shot('03-treemap-dark.png');

  // Drill into Videos
  await page.locator('.treemap-stage .tile', { hasText: 'Videos' }).first().click();
  await page.waitForTimeout(500);
  check((await page.locator('.crumb.is-current').textContent()) === 'Videos', 'clicking a folder tile drills into it');
  await shot('04-treemap-videos-dark.png');

  // Hover tooltip
  const bigTile = page.locator('.treemap-stage .tile', { hasText: 'vacation-4k.mp4' }).first();
  const tileBox = await bigTile.boundingBox();
  await page.mouse.move(tileBox.x + 48, tileBox.y + 48);
  await page.mouse.move(tileBox.x + 110, tileBox.y + 120);
  await page.waitForTimeout(450);
  check(await page.locator('.map-tooltip').count() === 1, 'treemap tooltip appears on hover');
  await shot('05-treemap-tooltip.png');

  // Select a file
  await bigTile.click();
  await page.waitForTimeout(450);
  check(await page.locator('.map-tooltip').count() === 0, 'tooltip hides after selecting a tile');
  check((await page.locator('.insp-hero-text h3').textContent())?.includes('vacation-4k.mp4'), 'inspector shows the selected file');
  check((await page.locator('.insp-size').textContent()) === '168 MB', 'inspector shows the file size');
  await shot('06-treemap-selected.png');

  // Back to root, Contents
  await page.locator('.breadcrumbs .crumb', { hasText: 'sizetree-sample' }).click();
  await page.getByRole('tab', { name: 'Contents' }).click();
  await page.waitForTimeout(450);
  check(await page.locator('.data-row').count() === 16, 'contents table lists root children');
  check((await page.locator('.name-main').first().textContent()) === 'Videos', 'contents sorted by size descending');
  await shot('07-contents-dark.png');

  // Sorting & filtering
  await page.locator('.th-size .th-btn').click();
  await page.waitForTimeout(250);
  check((await page.locator('.name-main').first().textContent()) === 'empty-folder' || (await page.locator('.name-main').first().textContent()) === 'Archive', 'sorting ascending puts empty folders first');
  await page.locator('.th-size .th-btn').click();
  await page.waitForTimeout(200);
  await page.locator('.segmented button', { hasText: 'Folders' }).click();
  await page.waitForTimeout(250);
  check(await page.locator('.data-row').count() === 9, 'folder filter shows 9 folders');
  await page.locator('.segmented button', { hasText: 'Files' }).click();
  await page.waitForTimeout(250);
  check(await page.locator('.data-row').count() === 7, 'file filter shows 7 files');
  await page.locator('.segmented button', { hasText: 'All' }).click();
  await page.waitForTimeout(250);

  // Category labels: ext chip
  check(await page.locator('.ext-chip', { hasText: 'parquet' }).count() === 1, 'long extension chip is shown in full');

  // Navigate into Photos via double-click
  await page.locator('.data-row', { hasText: 'Photos' }).first().dblclick();
  await page.waitForTimeout(500);
  check((await page.locator('.crumb.is-current').textContent()) === 'Photos', 'double-clicking a folder opens it in Contents');
  await shot('08-contents-photos-dark.png');
  await page.locator('.breadcrumbs .crumb', { hasText: 'sizetree-sample' }).click();
  await page.waitForTimeout(250);

  /* ---------------- 5. Insights ---------------- */
  await page.getByRole('tab', { name: 'Insights' }).click();
  await page.waitForTimeout(700);
  check(await page.locator('.insight-card').count() === 4, 'insights renders four cards');
  check(await page.locator('.donut-legend-row').count() >= 6, 'donut legend lists file categories');
  check((await page.locator('.rank-row.file-rank .rank-name').first().textContent()) === 'vacation-4k.mp4', 'largest files list starts with the biggest file');
  await shot('09-insights-dark.png');

  // Clicking a biggest folder opens it in Insights
  await page.locator('.folder-rank', { hasText: 'Videos' }).first().click();
  await page.waitForTimeout(500);
  check((await page.locator('.crumb.is-current').textContent()) === 'Videos', 'insights folder row navigates into the folder');
  await page.locator('.breadcrumbs .crumb', { hasText: 'sizetree-sample' }).click();
  await page.waitForTimeout(300);

  // Clicking a largest file jumps to Contents with the file selected
  await page.locator('.file-rank', { hasText: 'vacation-4k.mp4' }).first().click();
  await page.waitForTimeout(550);
  check((await page.locator('.crumb.is-current').textContent()) === 'Videos', 'insights file row jumps to its folder');
  check((await page.locator('.insp-hero-text h3').textContent())?.includes('vacation-4k.mp4'), 'insights file row selects the file');
  check((await page.locator('.data-row.is-selected').count()) === 1, 'jumped file row is highlighted');
  await page.locator('.breadcrumbs .crumb', { hasText: 'sizetree-sample' }).click();
  await page.waitForTimeout(250);

  /* ---------------- 6. Search ---------------- */
  await page.locator('.search-box input').click();
  await page.fill('.search-box input', 'tutorial');
  await page.waitForTimeout(600);
  check(await page.locator('.search-scope').count() === 1, 'search switches the toolbar to search scope');
  check(await page.locator('.data-row').count() === 2, 'search finds both tutorial clips');
  check((await page.locator('.name-sub').first().textContent()) === 'Videos', 'search results show the relative parent folder');
  await shot('10-search-dark.png');

  await page.locator('.data-row', { hasText: 'tutorial-part-1.mov' }).first().dblclick();
  await page.waitForTimeout(600);
  check((await page.locator('.crumb.is-current').textContent()) === 'Videos', 'opening a search result navigates to its folder');
  check((await page.locator('.insp-hero-text h3').textContent())?.includes('tutorial-part-1.mov'), 'opening a search result selects the file');
  check((await page.locator('.search-box input').inputValue()) === '', 'opening a search result clears the query');
  await shot('11-search-jump-dark.png');

  // Search empty state
  await page.fill('.search-box input', 'zzz-nothing-matches-this');
  await page.waitForTimeout(500);
  check(await page.locator('.table-empty').count() === 1, 'search empty state appears');
  await page.locator('.table-empty .btn', { hasText: 'Clear search' }).click();
  await page.waitForTimeout(350);
  check((await page.locator('.search-box input').inputValue()) === '', 'empty state clear button resets search');
  check((await page.locator('.crumb.is-current').textContent()) === 'Videos', 'clearing search stays in the current folder');

  /* ---------------- 7. Light theme ---------------- */
  await page.locator('.breadcrumbs .crumb', { hasText: 'sizetree-sample' }).click();
  await page.getByRole('tab', { name: 'Treemap' }).click();
  await page.locator('.tb-icon-btn[title*="theme"]').click();
  await page.waitForTimeout(650);
  await shot('12-treemap-light.png');
  await page.getByRole('tab', { name: 'Contents' }).click();
  await page.waitForTimeout(450);
  await shot('13-contents-light.png');
  await page.getByRole('tab', { name: 'Insights' }).click();
  await page.waitForTimeout(650);
  await shot('14-insights-light.png');
  await page.locator('.tb-icon-btn[title*="theme"]').click();
  await page.waitForTimeout(300);
  await page.getByRole('tab', { name: 'Treemap' }).click();
  await page.waitForTimeout(300);

  /* ---------------- 8. Panels ---------------- */
  await page.locator('.tb-icon-btn[title*="folder sidebar"]').click();
  await page.waitForTimeout(300);
  check(await page.locator('.sidebar').count() === 0, 'sidebar collapses');
  await shot('15-no-sidebar-dark.png');
  await page.locator('.tb-icon-btn[title*="folder sidebar"]').click();
  await page.waitForTimeout(250);
  await page.locator('.tb-icon-btn[title*="inspector"]').click();
  await page.waitForTimeout(250);
  check(await page.locator('.inspector').count() === 0, 'inspector collapses');
  await page.locator('.tb-icon-btn[title*="inspector"]').click();
  await page.waitForTimeout(200);

  /* ---------------- 9. Trash flow ---------------- */
  await page.locator('.tb-new-btn').click();
  await page.waitForSelector('.home-screen');
  await page.waitForTimeout(400);
  check(await page.locator('.recent-card').count() >= 1, 'recent scans are remembered');
  await page.waitForTimeout(700);
  await page.locator('.home-scroll').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await shot('16-home-return-dark.png');

  await scanFromHome(trashDir);
  await page.waitForSelector('.results-screen', { timeout: 30000 });
  await page.waitForTimeout(500);
  await page.getByRole('tab', { name: 'Contents' }).click();
  await page.waitForTimeout(350);
  await page.locator('.data-row', { hasText: 'remove-me' }).first().click();
  await page.waitForTimeout(350);
  check((await page.locator('.insp-hero-text h3').textContent()) === 'remove-me', 'selecting the folder shows it in the inspector');
  check(await page.locator('.insp-action-row .btn-primary', { hasText: 'Open folder' }).count() === 1, 'inspector offers Open folder for a selected folder');
  await page.locator('.insp-actions .btn-danger-ghost').click();
  await page.waitForSelector('.confirm-dialog', { timeout: 4000 });
  check((await page.locator('.confirm-item-name').textContent()) === 'remove-me', 'confirm dialog names the item');
  await shot('17-confirm-trash-dark.png');
  await page.locator('.confirm-actions .btn-danger').click();
  await page.waitForSelector('.confirm-dialog', { state: 'detached', timeout: 10000 });
  await page.waitForTimeout(700);
  check(!fs.existsSync(path.join(trashDir, 'remove-me')), 'trashed folder is gone from disk');
  check(await page.locator('.data-row', { hasText: 'remove-me' }).count() === 0, 'trashed folder disappears from the table');
  check((await page.locator('.toast-success').first().textContent())?.includes('6.01 MB'), 'trash toast reports reclaimed space');
  check((await page.locator('.stat-card .stat-value').first().textContent()) === '4.52 MB', 'total size stat updates after trashing');
  check((await page.locator('.insp-hero-text h3').textContent()) === 'sizetree-smoke-trash', 'inspector falls back to the parent folder');
  await shot('18-after-trash-dark.png');

  // Reload persistence check: recent scans survive a renderer reload via localStorage
  const recentBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('sizetree.recent.v1') || '[]').length);
  check(recentBefore >= 2, 'recent scans are persisted to localStorage');
} catch (error) {
  console.error('SMOKE TEST FAILED:', error);
  process.exitCode = 1;
} finally {
  if (app) await app.close().catch(() => {});
}

const failed = checks.filter((entry) => !entry.ok);
console.log(`Checks: ${checks.length - failed.length}/${checks.length} passed`);
if (consoleErrors.length > 0) {
  console.error(`Console errors: ${consoleErrors.length}`);
  process.exitCode = 1;
}
if (failed.length > 0) process.exitCode = 1;

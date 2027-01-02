import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { resolve, dirname, extname } from 'node:path';
import assert from 'node:assert/strict';

const manifest = process.argv[2];
if (!manifest) throw new Error('Укажите путь к JSON со списком снимков и ожидаемых категорий');
const cases = JSON.parse(await readFile(manifest, 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp' };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost' || !/^\/(?:index\.html|src\/|vendor\/ocr\/|assets\/)/.test(url.pathname)) {
      return route.abort();
    }
    const path = url.pathname.slice(1);
    return route.fulfill({ path, contentType: types[extname(path)] || 'application/octet-stream' });
  });
  await page.goto('http://localhost/index.html');
  await page.click('#closeHelp');
  await page.setInputFiles('#ocrInput', cases.map(item => resolve(dirname(manifest), item.file)));
  await page.waitForSelector('#ocrSummary:not([hidden]), #reviewDialog[open]', { timeout: 120000 });
  assert.equal(await page.locator('#reviewDialog').isVisible(), false, 'Снимок требует проверки');
  const actual = await page.evaluate(() => JSON.parse(localStorage.getItem('cashbackWallpaper.entries.v1'))
    .map(e => [e.bankId, e.category, e.percent]));
  const expected = cases.flatMap(item => item.categories.map(pair => [item.bank, ...pair]));
  assert.deepEqual(actual, expected);
  console.log('Проверено снимков:', cases.length, 'категорий:', actual.length);
} finally {
  await browser.close();
}

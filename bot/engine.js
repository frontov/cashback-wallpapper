import { chromium } from 'playwright-core';
import { resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const origin = 'http://localhost';
const pageUrl = origin + '/renderer.html';
const scripts = ['bot/renderer.js', 'src/', 'vendor/ocr/'];

async function serveAssets(route) {
  const url = new URL(route.request().url());
  const file = url.href === pageUrl ? 'bot/renderer.html' : url.pathname.slice(1);
  const path = resolve(root, file);
  const script = file.endsWith('.js') && scripts.some(prefix => file.startsWith(prefix));
  const language = /^vendor\/ocr\/(rus|eng)\.traineddata\.gz$/.test(file);
  if (url.origin !== origin || !path.startsWith(root + sep) || (!script && !language && url.href !== pageUrl)) {
    return route.abort();
  }
  const contentType = script ? 'text/javascript' : language ? 'application/octet-stream' : 'text/html';
  await route.fulfill({ path, contentType });
}

let browser;
async function openBrowser() {
  if (!browser?.isConnected()) {
    browser = await chromium.launch({ chromiumSandbox: true, executablePath: process.env.CHROMIUM_PATH || undefined });
  }
  return browser;
}

async function generate({ screenshots, theme, background }, download) {
  const context = await (await openBrowser()).newContext({ serviceWorkers: 'block' });
  const timeout = setTimeout(() => context.close().catch(() => {}), 180_000);
  try {
    await context.route('**/*', serveAssets);
    const page = await context.newPage();
    await page.goto(pageUrl);
    let missed = 0;
    for (const file of screenshots) {
      const data = await download(file);
      const count = await page.evaluate(input => window.cashbaker.recognize(input), data.toString('base64'));
      if (!count) missed++;
    }
    if (missed === screenshots.length) return null;
    const photo = background ? (await download(background)).toString('base64') : null;
    const result = await page.evaluate(input => window.cashbaker.render(input), { theme, photo });
    return { ...result, png: Buffer.from(result.png, 'base64'), missed };
  } finally {
    clearTimeout(timeout);
    await context.close();
  }
}

async function closeBrowser() {
  await browser?.close();
}

export { generate, openBrowser, closeBrowser };

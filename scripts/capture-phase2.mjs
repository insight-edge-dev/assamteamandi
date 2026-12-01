import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
/* global document, getComputedStyle */
import { fileURLToPath, URL } from 'node:url';
const require = createRequire(
  new URL('../apps/web/package.json', import.meta.url),
);
const { chromium, webkit } = require('@playwright/test');
const address = new URL(
  process.env.PHASE2_PREVIEW_URL ?? 'http://127.0.0.1:3200',
);
if (!['localhost', '127.0.0.1'].includes(address.hostname))
  throw new Error('Local preview only');
const directory = new URL('../tmp/phase2-review/', import.meta.url);
await mkdir(directory, { recursive: true });
const results = [];
for (const [name, engine, width, height] of [
  ['desktop', chromium, 1440, 1000],
  ['mobile', webkit, 390, 844],
]) {
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion: 'reduce',
      ...(name === 'mobile' ? { isMobile: true, hasTouch: true } : {}),
    });
    const page = await context.newPage();
    for (const [surface, path] of [
      ['register', '/register'],
      ['login', '/login'],
      ['verify-phone', '/account/verify-phone'],
      ['professional-profile', '/account/professional-profile'],
    ]) {
      await page.goto(new URL(path, address).href);
      await page
        .getByText('Account services are not connected yet.', { exact: true })
        .waitFor();
      await page.evaluate(() => document.fonts.ready);
      results.push({
        surface,
        width,
        ...(await page.evaluate(() => ({
          overflow:
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
          headingFont: getComputedStyle(document.querySelector('h1'))
            .fontFamily,
          bodyFont: getComputedStyle(document.body).fontFamily,
          loadedFonts: [...document.fonts]
            .filter((face) => face.status === 'loaded')
            .map((face) => face.family),
        }))),
      });
      await page.screenshot({
        path: fileURLToPath(new URL(`${surface}-${name}.png`, directory)),
        fullPage: true,
      });
    }
  } finally {
    await browser.close();
  }
}
await writeFile(
  new URL('checks.json', directory),
  `${JSON.stringify(results, null, 2)}\n`,
);
if (results.some((result) => result.overflow))
  throw new Error('Preview overflow');
console.log(
  `Captured ${results.length} real local account previews; no provider fixtures or SMS.`,
);

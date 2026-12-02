import { resolve } from 'node:path';
import { test, type Page } from '@playwright/test';

/** S71 visual evidence from synthetic fixtures (local, never committed). */
export async function capture(page: Page, name: string) {
  await page.screenshot({
    path: resolve(
      __dirname,
      `../../../tmp/s71/fixtures/${name}-${test.info().project.name}.png`,
    ),
    fullPage: true,
  });
}

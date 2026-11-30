import { test } from '@playwright/test';
import { loginAs } from './helpers';
test('probe failed requests', async ({ page }) => {
  page.on('response', (r) => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()); });
  page.on('pageerror', (e) => console.log('PAGEERR', String(e)));
  await loginAs(page, '01712345678', 'test1234');
  await page.goto('/moments?tab=feed');
  await page.waitForTimeout(5000);
});

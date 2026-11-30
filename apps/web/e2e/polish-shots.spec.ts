import { test } from '@playwright/test';
import { loginAs } from './helpers';

test('polish screenshots', async ({ page }) => {
  await loginAs(page, '01712345678', 'test1234');
  for (const [name, path] of [['profile','/profile'],['settings','/settings'],['rides','/rides'],['moments','/moments'],['food','/food']] as const) {
    await page.goto(path);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(900);
    await page.screenshot({ path: `e2e/shots/polish2-${name}.png` });
  }
  await page.goto('/moments');
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(800);
  const story = page.locator('.story').first();
  if (await story.count()) {
    await story.click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: 'e2e/shots/polish2-story-viewer.png' });
  }
});

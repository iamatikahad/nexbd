import { test, expect } from '@playwright/test';
import { loginAs } from './helpers';

test('polish checks', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await loginAs(page, '01712345678', 'test1234');

  await page.goto('/profile'); await page.waitForLoadState('networkidle').catch(()=>{});
  await expect(page.getByTitle('Add cover photo').or(page.getByTitle('Change cover photo'))).toBeVisible();
  await expect(page.getByLabel('Set profile photo').or(page.getByLabel('Change profile photo'))).toBeVisible();

  await page.goto('/settings'); await page.waitForLoadState('networkidle').catch(()=>{});
  await expect(page.getByText('Reduce motion')).toBeVisible();

  await page.goto('/rides'); await page.waitForLoadState('networkidle').catch(()=>{});
  await expect(page.getByRole('button', { name: 'P: Gulshan 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: /My location/ }).first()).toBeVisible();

  await page.goto('/moments'); await page.waitForLoadState('networkidle').catch(()=>{});
  const story = page.locator('.story').first();
  if (await story.count()) {
    await story.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
  }

  await page.goto('/food'); await page.waitForLoadState('networkidle').catch(()=>{});
  const body = await page.textContent('body');
  expect(body).not.toContain('¿¿¿');

  console.log('PAGE ERRORS:', JSON.stringify(errors.slice(0,10)));
});

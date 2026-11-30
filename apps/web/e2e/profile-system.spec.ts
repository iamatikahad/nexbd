import { test, expect } from '@playwright/test';
import { loginAs } from './helpers';

test('profile system: owner menu, albums tab, visitor page', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await loginAs(page, '01712345678', 'test1234');

  // owner profile: new controls
  await page.goto('/profile');
  await page.waitForSelector('text=Profile', { timeout: 20000 });
  await expect(page.locator('button:has-text("Copy link")')).toBeVisible();
  await expect(page.locator('button:has-text("Share")')).toBeVisible();
  await page.locator('button[aria-label="Profile options"]').click();
  await expect(page.locator('button:has-text("View as visitor")')).toBeVisible();
  await expect(page.locator('button:has-text("Lock profile")')).toBeVisible();
  await expect(page.locator('button:has-text("professional mode")')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('body').click({ position: { x: 5, y: 5 } });

  // posts tab: composer + post cards
  await page.locator('button.tab:has-text("Posts")').click();
  await expect(page.locator('textarea[placeholder*="mind"]')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('button:has-text("Post")').last()).toBeVisible();

  // photos tab → albums
  await page.locator('button.tab:has-text("Photos")').click();
  await expect(page.locator('.section-title:has-text("Albums")')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('button:has-text("New album")')).toBeVisible();

  // temporary avatar options in avatar menu
  await page.locator('button[aria-label="Profile photo options"], button[aria-label="Set profile photo"]').first().click();
  await expect(page.locator('text=Temporary photo')).toBeVisible();
  await expect(page.locator('button:has-text("1 hour")')).toBeVisible();
  await page.keyboard.press('Escape');

  // visitor view of own profile
  await page.goto('/u/iamatikahad');
  await page.waitForSelector('text=Atik', { timeout: 20000 });
  await expect(page.locator('button:has-text("Copy link")')).toBeVisible();

  const realErrors = errors.filter((e) => !e.includes('favicon') && !e.includes('React DevTools'));
  console.log('ERRORS:', JSON.stringify(realErrors));
  expect(realErrors).toHaveLength(0);
});

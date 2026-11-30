import { test, expect } from '@playwright/test';
import { loginAs } from './helpers';

test('profile cover & avatar editors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await loginAs(page, '01712345678', 'test1234');
  await page.goto('/profile');
  await page.waitForSelector('text=Profile', { timeout: 20000 });

  // tabs present
  for (const t of ['Posts', 'About', 'Friends', 'Photos', 'Videos']) {
    await expect(page.locator(`button:has-text("${t}")`).first()).toBeVisible();
  }

  // open cover editor via menu
  await page.locator('button[title="Cover photo options"]').click();
  await page.locator('button:has-text("cover photo")').click();
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'cover.png', mimeType: 'image/png',
    buffer: Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c626001000000ffff03000006000557bfabd40000000049454e44ae426082', 'hex'),
  });
  // editor modal should appear (even if image fails to decode, modal exists)
  await page.waitForTimeout(1500);
  const editorVisible = await page.locator('text=Cover photo').count();
  expect(editorVisible).toBeGreaterThan(0);
  // cancel out
  await page.locator('button:has-text("Cancel")').last().click();

  // avatar editor
  await page.locator('button[aria-label="Profile photo options"], button[aria-label="Set profile photo"]').first().click();
  await page.locator('button:has-text("Set photo"), button:has-text("Change photo")').first().click();
  await page.locator('input[type=file]').last().setInputFiles({
    name: 'av.png', mimeType: 'image/png',
    buffer: Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c626001000000ffff03000006000557bfabd40000000049454e44ae426082', 'hex'),
  });
  await page.waitForTimeout(1500);
  // editor modal opened — close it via its Cancel button
  await page.locator('[role="dialog"] button:has-text("Cancel")').click();
  // confirm remove dialog exists on menu
  await page.locator('button[aria-label="Profile photo options"], button[aria-label="Set profile photo"]').first().click();
  await expect(page.locator('button:has-text("Remove"), button:has-text("View photo"), button:has-text("Reposition")').first()).toBeVisible();

  const realErrors = errors.filter((e) => !e.includes('favicon') && !e.includes('React DevTools'));
  console.log('ERRORS:', JSON.stringify(realErrors));
  expect(realErrors).toHaveLength(0);
});

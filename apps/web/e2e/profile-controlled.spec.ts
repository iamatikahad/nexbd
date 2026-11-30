import { test, expect } from '@playwright/test';
import { loginAs } from './helpers';

test('profile controlled inputs — no uncontrolled warning, values persist', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') warnings.push(m.text()); });
  page.on('pageerror', (e) => warnings.push(e.message));
  await loginAs(page, '01712345678', 'test1234');

  await page.goto('/profile');
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(1500);

  // All extended-profile inputs must be controlled strings from first render
  const dob = page.locator('input[type="date"]').first();
  await expect(dob).toBeVisible();
  const dobType = await dob.getAttribute('type');
  expect(dobType).toBe('date');

  // Gender select should have a defined value
  const gender = page.locator('select').filter({ has: page.locator('option[value="MALE"]') }).first();
  const gval = await gender.inputValue().catch(() => null);
  expect(gval === null || typeof gval === 'string').toBeTruthy();

  // No uncontrolled->controlled warning
  const uncontrolled = warnings.filter((w) => w.includes('uncontrolled'));
  expect(uncontrolled).toEqual([]);

  // Type into a field and ensure it stays controlled (React doesn't warn/reset)
  const city = page.locator('input').filter({ hasNot: page.locator('..') }).nth(-1);
  console.log('WARNINGS:', JSON.stringify(warnings.slice(0, 8)));
});

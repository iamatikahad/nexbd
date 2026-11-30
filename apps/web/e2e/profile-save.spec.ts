import { test, expect } from '@playwright/test';
import { loginAs, api } from './helpers';

test('profile save preserves fields', async ({ page }) => {
  const a = await loginAs(page, '01712345678', 'test1234');
  await page.goto('/profile');
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(1500);

  const before = await api(a.accessToken, 'GET', '/users/me/profile-full');
  const cityBefore = before?.data?.profile?.city ?? '';

  const cityInput = page.locator('label', { hasText: 'City' }).locator('input').first();
  await cityInput.fill('Dhaka');
  await page.getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByText('Profile details saved.')).toBeVisible({ timeout: 10000 });

  const after = await api(a.accessToken, 'GET', '/users/me/profile-full');
  expect(after?.data?.profile?.city).toBe('Dhaka');
  await api(a.accessToken, 'PUT', '/users/me/profile-full', { city: cityBefore });
});

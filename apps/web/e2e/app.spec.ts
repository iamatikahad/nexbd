import { test, expect } from '@playwright/test';
import { loginAs } from './helpers';

const USER1 = { id: '01712345678', pw: 'test1234' }; // SUPER_ADMIN seed user
const USER2 = { id: '01812345678', pw: 'test1234' }; // normal USER

test.describe('authentication', () => {
  test('login page renders', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('input').first()).toBeVisible();
    await expect(page.locator('button', { hasText: /sign in|log in/i })).toBeVisible();
  });

  test('rejects wrong password', async ({ page }) => {
    await page.goto('/login');
    await page.locator('input').first().fill(USER1.id);
    await page.locator('input[type="password"]').fill('definitely-wrong');
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page.locator('text=/invalid|incorrect|failed|error/i').first()).toBeVisible({ timeout: 10000 });
    await expect(page).toHaveURL(/login/);
  });

  test('successful UI login lands on dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.locator('input').first().fill(USER1.id);
    await page.locator('input[type="password"]').fill(USER1.pw);
    await page.getByRole('button', { name: /sign in/i }).click();
    await page.waitForURL(/dashboard|chat|\/$/, { timeout: 15000 });
    await expect(page.locator('body')).not.toContainText('Sign in to continue');
  });
});

test.describe('authenticated pages', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, USER1.id, USER1.pw);
  });

  test('dashboard loads', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.locator('body')).toContainText(/dashboard|welcome/i, { timeout: 15000 });
  });

  test('chat page loads conversations', async ({ page }) => {
    await page.goto('/chat');
    await expect(page.locator('text=/conversation|chat|select/i').first()).toBeVisible({ timeout: 15000 });
  });

  test('moments feed loads', async ({ page }) => {
    await page.goto('/moments');
    await expect(page.locator('body')).toContainText(/post|share|moment/i, { timeout: 15000 });
  });

  test('friends page shows friend code card', async ({ page }) => {
    await page.goto('/friends');
    await expect(page.locator('text=/friend code|friend id/i').first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('img[alt*="QR" i]')).toBeVisible();
  });

  test('market page loads products', async ({ page }) => {
    await page.goto('/market');
    await expect(page.locator('body')).toContainText(/market|product|cart/i, { timeout: 15000 });
  });

  test('payments page loads providers', async ({ page }) => {
    await page.goto('/payments');
    await expect(page.locator('body')).toContainText(/payment|bkash|nagad|rocket/i, { timeout: 15000 });
  });

  test('admin page accessible to admin user', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.locator('body')).toContainText(/admin|stat|user/i, { timeout: 15000 });
  });

  test('wallet page loads balance and tabs', async ({ page }) => {
    await page.goto('/wallet');
    await expect(page.locator('body')).toContainText(/balance|wallet|send|top.?up/i, { timeout: 15000 });
  });

  test('notifications page loads', async ({ page }) => {
    await page.goto('/notifications');
    await expect(page.locator('body')).toContainText(/notification|unread|preferences/i, { timeout: 15000 });
  });

  test('support page loads tickets and FAQ', async ({ page }) => {
    await page.goto('/support');
    await expect(page.locator('body')).toContainText(/ticket|faq|support/i, { timeout: 15000 });
  });

  test('settings page loads preferences', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.locator('body')).toContainText(/language|theme|font/i, { timeout: 15000 });
  });

  test('miniapps page loads directory', async ({ page }) => {
    await page.goto('/miniapps');
    await expect(page.locator('body')).toContainText(/mini app|directory|installed/i, { timeout: 15000 });
  });
});

test.describe('authorization', () => {
  test('non-admin user is denied admin stats in UI context', async ({ page }) => {
    await loginAs(page, USER2.id, USER2.pw);
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
    // Direct API check through the page context — admin stats must 401/403
    const res = await page.evaluate(async () => {
      const t = localStorage.getItem('nexbd_access');
      const r = await fetch('http://localhost:4000/api/admin/stats', {
        headers: { Authorization: `Bearer ${t}` },
      });
      return r.status;
    });
    expect([401, 403]).toContain(res);
  });

  test('unauthenticated visit redirects to login', async ({ page }) => {
    await page.goto('/dashboard');
    await page.waitForURL(/login/, { timeout: 10000 });
  });
});

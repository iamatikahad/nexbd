import { test, expect } from '@playwright/test';
import { api, loginAs } from './helpers';

test('app shell: rail, topbar, bottomnav, gradient bubble, calls page', async ({ browser }) => {
  test.setTimeout(180_000); // desktop + mobile contexts, API-driven message round-trip
  // Desktop rail
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const auth = await loginAs(page, '01712345678', 'test1234');
  await page.goto('/chat');
  await page.waitForTimeout(1200);

  const rail = page.locator('.sidebar');
  await expect(rail).toBeVisible();
  expect(await rail.locator('a').count()).toBeGreaterThanOrEqual(15);
  await expect(rail.locator('a[href="/calls"]')).toHaveAttribute('aria-label', 'Calls');
  await page.screenshot({ path: 'e2e/shots/nav-01-desktop-rail.png' });

  // /calls page
  await page.goto('/calls');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'e2e/shots/nav-02-calls-page.png' });

  // gradient outgoing bubble
  const convs = await api(auth.accessToken, 'GET', '/chat/conversations');
  const direct = (convs.data as { id: number; type: string }[]).find((c) => c.type === 'DIRECT')!;
  const tag = `grad-${Date.now()}`;
  await api(auth.accessToken, 'POST', `/chat/conversations/${direct.id}/messages`, { msgType: 'TEXT', content: tag + ' grad check' });
  await page.goto('/chat');
  await page.waitForTimeout(1200);
  await page.locator(`text=${tag}`).first().click();
  await page.locator('textarea[placeholder^="Type a message"]').waitFor({ timeout: 15000 });
  await page.waitForTimeout(600);
  const bg = await page.locator(`[data-msg-id]`, { hasText: tag + ' grad check' }).last().evaluate((el) => {
    const inner = el.querySelector('div[style*="border-radius"]') as HTMLElement;
    return inner ? getComputedStyle(inner).backgroundImage : 'none';
  });
  expect(bg).toContain('gradient');
  await page.screenshot({ path: 'e2e/shots/nav-03-gradient-bubble.png' });

  // dark mode toggle in rail
  await page.locator('.sidebar button[title*="mode" i]').first().click({ force: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/shots/nav-04-dark-mode.png' });
  await page.locator('.sidebar button[title*="mode" i]').first().click({ force: true }); // restore

  await ctx.close();

  // Mobile: topbar + bottomnav
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mp = await mctx.newPage();
  await loginAs(mp, '01712345678', 'test1234');
  await mp.goto('/chat');
  await mp.waitForTimeout(1200);
  await expect(mp.locator('.mobile-topbar')).toBeVisible();
  await expect(mp.locator('.mobile-bottomnav a[href="/calls"]')).toBeVisible();
  await expect(mp.locator('.mobile-bottomnav a[href="/friends"]')).toBeVisible();
  await mp.screenshot({ path: 'e2e/shots/nav-05-mobile-chats.png' });
  await mp.goto('/calls');
  await mp.waitForTimeout(800);
  await mp.screenshot({ path: 'e2e/shots/nav-06-mobile-calls.png' });
  await mctx.close();
});

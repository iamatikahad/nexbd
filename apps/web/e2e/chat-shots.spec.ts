import { test } from '@playwright/test';
import { api, loginAs, injectAuth } from './helpers';

test('capture message-action screenshots', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const a = await loginAs(page, '01712345678', 'test1234');
  const me = await api(a.accessToken, 'GET', '/users/me');
  const u2 = await api(a.accessToken, 'GET', '/chat/conversations');
  const conv = (u2.data as { id: number }[])[0];
  const marker = `shot-${Date.now()}`;
  await api(a.accessToken, 'POST', `/chat/conversations/${conv.id}/messages`, { msgType: 'TEXT', content: marker });

  await page.goto('/chat');
  await page.locator('text=' + marker).first().click();
  await page.locator('textarea[placeholder^="Type a message"]').waitFor({ timeout: 15000 });
  const row = page.locator(`[data-msg-id]`, { hasText: marker }).first();
  await row.scrollIntoViewIfNeeded();
  await row.hover();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/shots/toolbar-desktop.png' });
  await page.getByRole('button', { name: 'React to message' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/shots/reactions-desktop.png' });
  await page.keyboard.press('Escape');
  await row.hover();
  await page.getByRole('button', { name: 'More options' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/shots/menu-desktop.png' });
  await ctx.close();

  // mobile
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const mp = await mctx.newPage();
  await injectAuth(mp, a.accessToken, a.refreshToken);
  await mp.goto('/chat');
  await mp.locator('text=' + marker).first().click();
  await mp.locator('textarea[placeholder^="Type a message"]').waitFor({ timeout: 15000 });
  const mrow = mp.locator(`[data-msg-id]`, { hasText: marker }).first();
  await mrow.scrollIntoViewIfNeeded();
  const box = await mrow.boundingBox();
  if (box) {
    await mp.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await mp.waitForTimeout(700);
  }
  await mp.screenshot({ path: 'e2e/shots/mobile-chat.png' });
  await mctx.close();
});

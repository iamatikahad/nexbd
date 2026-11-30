import { test } from '@playwright/test';
import { api, loginAs, injectAuth } from './helpers';

test('capture chat settings menu + composer screenshots', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const a = await loginAs(page, '01712345678', 'test1234');
  const convs = await api(a.accessToken, 'GET', '/chat/conversations-advanced');
  const direct = (convs.data as { id: number; type: string }[]).find((c) => c.type === 'DIRECT')!;
  const marker = `menu-shot-${Date.now()}`;
  await api(a.accessToken, 'POST', `/chat/conversations/${direct.id}/messages`, { msgType: 'TEXT', content: marker });

  await page.goto('/chat');
  await page.locator('text=' + marker).first().click();
  await page.locator('textarea[placeholder^="Type a message"]').waitFor({ timeout: 15000 });
  await page.waitForTimeout(800);
  // composer with quick-react button (empty input)
  await page.screenshot({ path: 'e2e/shots/composer-quickreact.png' });
  // open chat settings menu
  await page.getByRole('button', { name: 'Chat settings' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/shots/chat-menu.png' });
  await page.keyboard.press('Escape');
  // emoji picker
  await page.getByRole('button', { name: 'Emoji' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/shots/emoji-picker.png' });
  await ctx.close();

  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const mp = await mctx.newPage();
  await injectAuth(mp, a.accessToken, a.refreshToken);
  await mp.goto('/chat');
  await mp.locator('text=' + marker).first().click();
  await mp.locator('textarea[placeholder^="Type a message"]').waitFor({ timeout: 15000 });
  await mp.waitForTimeout(600);
  await mp.screenshot({ path: 'e2e/shots/mobile-composer.png' });
  await mp.getByRole('button', { name: 'Chat settings' }).click();
  await mp.waitForTimeout(400);
  await mp.screenshot({ path: 'e2e/shots/mobile-chat-menu.png' });
  await mctx.close();
});

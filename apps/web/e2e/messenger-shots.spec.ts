import { test } from '@playwright/test';
import { api, loginAs, injectAuth } from './helpers';

test('messenger master screenshot set', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const a = await loginAs(page, '01712345678', 'test1234');
  const t2 = await fetch('http://localhost:4000/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: '01812345678', password: 'test1234' }),
  }).then((r) => r.json());
  const convs = await api(a.accessToken, 'GET', '/chat/conversations');
  const list = convs.data as { id: number; type: string }[];
  const direct = list.find((c) => c.type === 'DIRECT')!;
  const group = list.find((c) => c.type !== 'DIRECT');
  const mk = `shot-${Date.now()}`;
  await api(t2.data.accessToken, 'POST', `/chat/conversations/${direct.id}/messages`, { msgType: 'TEXT', content: mk + ' incoming hello' });
  await api(a.accessToken, 'POST', `/chat/conversations/${direct.id}/messages`, { msgType: 'TEXT', content: mk + ' outgoing reply' });

  await page.goto('/chat');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'e2e/shots/m2-01-full-page.png' });
  await page.locator('.chat-list').screenshot({ path: 'e2e/shots/m2-02-chat-list.png' }).catch(() => page.screenshot({ path: 'e2e/shots/m2-02-chat-list.png' }));
  // open direct conv
  await page.locator('text=' + mk + ' outgoing').first().click();
  await page.locator('textarea[placeholder^="Type a message"]').waitFor({ timeout: 15000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'e2e/shots/m2-03-active-chat.png' });
  // details panel
  await page.getByRole('button', { name: 'Chat details', exact: true }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/shots/m2-04-details-panel.png' });
  await page.getByRole('button', { name: 'Close chat details' }).click();
  // toolbars
  const inRow = page.locator(`[data-msg-id]`, { hasText: mk + ' incoming' }).first();
  const outRow = page.locator(`[data-msg-id]`, { hasText: mk + ' outgoing' }).first();
  await inRow.scrollIntoViewIfNeeded(); await inRow.hover(); await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/shots/m2-05-incoming-toolbar.png' });
  await page.getByRole('button', { name: 'React to message' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/shots/m2-06-incoming-reactions.png' });
  await page.keyboard.press('Escape');
  await outRow.scrollIntoViewIfNeeded(); await outRow.hover(); await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/shots/m2-07-outgoing-toolbar.png' });
  await page.keyboard.press('Escape');
  // context menu on message
  await outRow.hover();
  await page.getByRole('button', { name: 'More options' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/shots/m2-08-msg-context-menu.png' });
  await page.keyboard.press('Escape');
  // chat settings menu
  await page.getByRole('button', { name: 'Chat settings' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/shots/m2-09-chat-settings-menu.png' });
  await page.keyboard.press('Escape');
  // composer emoji + attach
  await page.getByRole('button', { name: 'Emoji' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/shots/m2-10-composer-emoji.png' });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Attach file' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/shots/m2-11-attach-menu.png' });
  await page.keyboard.press('Escape');
  // in-conversation search
  await page.locator('input[placeholder*="Search in chat"]').fill(mk);
  await page.getByRole('button', { name: 'Search messages' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'e2e/shots/m2-12-inconv-search.png' });
  // group conversation
  if (group) {
    await page.reload();
    await page.waitForTimeout(1200);
    await page.locator('strong', { hasText: /group|e2e|chat/i }).first().click().catch(() => {});
    await page.waitForTimeout(800);
    await page.screenshot({ path: 'e2e/shots/m2-13-group-chat.png' });
  }
  // conv row context menu
  await page.reload();
  await page.waitForTimeout(1200);
  const row = page.locator('.chat-list > div').last();
  const convRow = page.locator('div[role="button"]').filter({ has: page.locator('strong') }).first();
  await convRow.click({ button: 'right' });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/shots/m2-14-conv-context-menu.png' });
  await page.keyboard.press('Escape');
  await ctx.close();

  // ---------- MOBILE ----------
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const mp = await mctx.newPage();
  await injectAuth(mp, a.accessToken, a.refreshToken);
  await mp.goto('/chat');
  await mp.waitForTimeout(1200);
  await mp.screenshot({ path: 'e2e/shots/m3-01-mobile-list.png' });
  await mp.locator('text=' + mk + ' outgoing').first().click();
  await mp.locator('textarea[placeholder^="Type a message"]').waitFor({ timeout: 15000 });
  await mp.waitForTimeout(600);
  await mp.screenshot({ path: 'e2e/shots/m3-02-mobile-chat.png' });
  await mp.getByRole('button', { name: 'Emoji' }).click();
  await mp.waitForTimeout(300);
  await mp.screenshot({ path: 'e2e/shots/m3-03-mobile-emoji.png' });
  await mp.keyboard.press('Escape');
  await mp.getByRole('button', { name: 'Chat settings' }).click();
  await mp.waitForTimeout(400);
  await mp.screenshot({ path: 'e2e/shots/m3-04-mobile-chat-menu.png' });
  await mp.keyboard.press('Escape');
  // mobile long-press
  const mrow = mp.locator(`[data-msg-id]`, { hasText: mk + ' outgoing' }).first();
  await mrow.scrollIntoViewIfNeeded();
  const box = await mrow.boundingBox();
  const cx = box!.x + box!.width / 2, cy = box!.y + box!.height / 2;
  await mp.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y) as HTMLElement;
    const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t], targetTouches: [t], changedTouches: [t] }));
  }, [cx, cy]);
  await mp.waitForTimeout(700);
  await mp.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y) as HTMLElement;
    const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t] }));
  }, [cx, cy]);
  await mp.waitForTimeout(300);
  await mp.screenshot({ path: 'e2e/shots/m3-05-mobile-longpress.png' });
  await mctx.close();
});

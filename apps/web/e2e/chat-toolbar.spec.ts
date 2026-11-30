import { test, expect } from '@playwright/test';
import { api, loginAs, injectAuth } from './helpers';

const USER1 = '01712345678';
const USER2 = '01812345678';
const PW = 'test1234';

test.describe('messenger toolbar + emoji regression', () => {
  test('toolbar sides, pickers, composer emoji, mobile long-press', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const a = await loginAs(page, USER1, PW);
    const t2 = await fetch('http://localhost:4000/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: USER2, password: PW }),
    }).then((r) => r.json());
    const t2tok = t2.data.accessToken;
    const convs = await api(a.accessToken, 'GET', '/chat/conversations');
    const conv = (convs.data as { id: number; type: string }[]).find((c) => c.type === 'DIRECT')!;
    const mk = `tb-${Date.now()}`;
    const inM = await api(t2tok, 'POST', `/chat/conversations/${conv.id}/messages`, { msgType: 'TEXT', content: mk + '-in' });
    const outM = await api(a.accessToken, 'POST', `/chat/conversations/${conv.id}/messages`, { msgType: 'TEXT', content: mk + '-out' });

    await page.goto('/chat');
    await page.locator('text=' + mk + '-out').first().click();
    await page.locator('textarea[placeholder^="Type a message"]').waitFor({ timeout: 15000 });
    await page.waitForTimeout(600);

    const geo = (mid: number) => page.evaluate((id) => {
      const r = document.querySelector(`[data-msg-id="${id}"]`)!;
      const tb = r.querySelector('.msg-toolbar')!.getBoundingClientRect();
      const rr = r.getBoundingClientRect();
      return { rowL: rr.left, rowR: rr.right, tbL: tb.left, tbR: tb.right };
    }, mid);

    // INCOMING: toolbar on RIGHT side of bubble
    const inRow = page.locator(`[data-msg-id="${inM.data.id}"]`);
    await inRow.scrollIntoViewIfNeeded(); await inRow.hover(); await page.waitForTimeout(250);
    let g = await geo(inM.data.id);
    expect(Math.abs(g.tbR - g.rowR)).toBeLessThan(2);       // right edge aligned
    expect(g.tbL).toBeGreaterThan(g.rowL);                  // extends leftward, on right side
    await page.screenshot({ path: 'e2e/shots/fix-incoming-toolbar.png' });
    // reaction picker for incoming — also right side
    await page.getByRole('button', { name: 'React to message' }).click();
    await page.waitForTimeout(250);
    const pickGeo = await page.evaluate((id) => {
      const r = document.querySelector(`[data-msg-id="${id}"]`)!;
      const p = r.querySelector('.reaction-picker')!.getBoundingClientRect();
      const rr = r.getBoundingClientRect();
      return { rowL: rr.left, rowR: rr.right, pL: p.left, pR: p.right };
    }, inM.data.id);
    expect(Math.abs(pickGeo.pR - pickGeo.rowR)).toBeLessThan(2);
    await page.screenshot({ path: 'e2e/shots/fix-incoming-reactions.png' });
    await page.keyboard.press('Escape');

    // OUTGOING: toolbar on LEFT side
    const outRow = page.locator(`[data-msg-id="${outM.data.id}"]`);
    await outRow.scrollIntoViewIfNeeded(); await outRow.hover(); await page.waitForTimeout(250);
    g = await geo(outM.data.id);
    expect(Math.abs(g.tbL - g.rowL)).toBeLessThan(2);       // left edge aligned
    expect(g.tbR).toBeLessThan(g.rowR);                     // extends rightward, on left side
    await page.screenshot({ path: 'e2e/shots/fix-outgoing-toolbar.png' });
    await page.getByRole('button', { name: 'React to message' }).click();
    await page.waitForTimeout(250);
    const pickGeo2 = await page.evaluate((id) => {
      const r = document.querySelector(`[data-msg-id="${id}"]`)!;
      const p = r.querySelector('.reaction-picker')!.getBoundingClientRect();
      const rr = r.getBoundingClientRect();
      return { rowL: rr.left, rowR: rr.right, pL: p.left, pR: p.right };
    }, outM.data.id);
    expect(Math.abs(pickGeo2.pL - pickGeo2.rowL)).toBeLessThan(2);
    await page.screenshot({ path: 'e2e/shots/fix-outgoing-reactions.png' });
    await page.keyboard.press('Escape');

    // Composer: quick-react when empty, send when typing; emoji inserts at cursor
    const ta = page.locator('textarea[placeholder^="Type a message"]');
    await ta.fill(''); // clear any persisted draft
    await expect(page.getByRole('button', { name: /Quick react/ })).toBeVisible();
    await page.getByRole('button', { name: 'Emoji' }).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: 'e2e/shots/fix-composer-emoji.png' });
    await ta.fill('hi');
    await page.locator('.emoji-picker button[title="😂"]').click();
    await expect(ta).toHaveValue('hi😂');
    await expect(page.getByRole('button', { name: 'Send message' })).toBeVisible();
    await ta.fill('');
    await expect(page.getByRole('button', { name: /Quick react/ })).toBeVisible();
    await ctx.close();

    // Mobile: long-press opens unified menu
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const mp = await mctx.newPage();
    await injectAuth(mp, a.accessToken, a.refreshToken);
    await mp.goto('/chat');
    await mp.locator('text=' + mk + '-out').first().click();
    await mp.locator('textarea[placeholder^="Type a message"]').waitFor({ timeout: 15000 });
    const mrow = mp.locator(`[data-msg-id="${outM.data.id}"]`);
    await mrow.scrollIntoViewIfNeeded();
    const box = await mrow.boundingBox();
    const cx = box!.x + box!.width / 2, cy = box!.y + box!.height / 2;
    // real long-press: dispatch touchstart, hold >450ms, then touchend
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
    await expect(mp.locator('.msg-menu')).toBeVisible();
    await mp.screenshot({ path: 'e2e/shots/fix-mobile-menu.png' });
    await mctx.close();
  });
});

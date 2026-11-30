import { test } from '@playwright/test';
import { api, loginAs } from './helpers';

test('probe toolbar geometry', async ({ page }) => {
  const a = await loginAs(page, '01712345678', 'test1234');
  const t2 = await fetch('http://localhost:4000/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: '01812345678', password: 'test1234' }),
  }).then((r) => r.json());
  const t2tok = t2.data.accessToken;
  const convs = await api(a.accessToken, 'GET', '/chat/conversations');
  const conv = (convs.data as { id: number; type: string }[]).find((c) => c.type === 'DIRECT')!;
  const mk = `probe-${Date.now()}`;
  // incoming first (from user2), then outgoing (from user1)
  const inM = await api(t2tok, 'POST', `/chat/conversations/${conv.id}/messages`, { msgType: 'TEXT', content: mk + '-in' });
  const outM = await api(a.accessToken, 'POST', `/chat/conversations/${conv.id}/messages`, { msgType: 'TEXT', content: mk + '-out' });

  await page.goto('/chat');
  await page.locator('text=' + mk + '-out').first().click();
  await page.locator('textarea[placeholder^="Type a message"]').waitFor({ timeout: 15000 });
  await page.waitForTimeout(800);

  for (const [label, id] of [['INCOMING', inM.data.id], ['OUTGOING', outM.data.id]] as const) {
    const row = page.locator(`[data-msg-id="${id}"]`);
    await row.scrollIntoViewIfNeeded();
    await row.hover();
    await page.waitForTimeout(300);
    const geo = await page.evaluate((mid) => {
      const r = document.querySelector(`[data-msg-id="${mid}"]`)!;
      const tb = r.querySelector('.msg-toolbar');
      const bubble = r.querySelector('div > div'); // first inner div = bubble wrapper? fallback below
      const bubbleEl = [...r.children].find((c) => (c as HTMLElement).style?.background) as HTMLElement | undefined;
      const rr = r.getBoundingClientRect();
      const tr = tb?.getBoundingClientRect();
      const br = bubbleEl?.getBoundingClientRect();
      const cs = getComputedStyle(r);
      return {
        row: { left: rr.left, right: rr.right, width: rr.width, alignSelf: cs.alignSelf },
        toolbar: tr ? { left: tr.left, right: tr.right, width: tr.width } : null,
        bubble: br ? { left: br.left, right: br.right, width: br.width } : null,
      };
    }, id);
    console.log(label, JSON.stringify(geo));
    await page.screenshot({ path: `e2e/shots/probe-${label.toLowerCase()}.png` });
  }
});

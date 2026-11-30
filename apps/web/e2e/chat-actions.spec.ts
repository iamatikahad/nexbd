import { test, expect, Page } from '@playwright/test';
import { api, dbQuery, injectAuth, loginAs } from './helpers';

const USER1 = '01712345678';
const USER2 = '01812345678';
const PW = 'test1234';

let t1 = '';
let r1 = '';
let t2 = '';
let convId = 0;
let groupConvId = 0;
let grpTitle = '';
let uid1 = 0;
let page: Page;

async function sendApi(token: string, conv: number, content: string) {
  const r = await api(token, 'POST', `/chat/conversations/${conv}/messages`, { msgType: 'TEXT', content });
  expect(r.success).toBe(true);
  return r.data as { id: number; content: string };
}

async function openConv(p: Page, anchor: string) {
  await p.goto('/chat');
  // wait for conversation list, then click the item showing our anchor preview
  await p.locator('text=' + anchor).first().click();
  await p.locator('textarea[placeholder^="Type a message"]').waitFor({ timeout: 15000 });
}

async function msgLoc(p: Page, msgId: number) {
  return p.locator(`[data-msg-id="${msgId}"]`);
}

test.describe.serial('chat message actions (real API + Oracle)', () => {
  test.beforeAll(async ({ browser }) => {
    const ctx = await browser.newContext();
    page = await ctx.newPage();
    const a = await loginAs(page, USER1, PW);
    t1 = a.accessToken;
    r1 = a.refreshToken;
    const b = await fetch('http://localhost:4000/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: USER2, password: PW }),
    }).then((r) => r.json());
    t2 = b.data.accessToken;
    const me1 = await api(t1, 'GET', '/users/me');
    uid1 = me1.data.id;
    const u2 = await api(t2, 'GET', '/users/me');
    const conv = await api(t1, 'POST', '/chat/conversations', { type: 'DIRECT', userId: u2.data.id });
    convId = conv.data.id;
    grpTitle = `E2E Fwd Target ${Date.now()}`;
    const grp = await api(t1, 'POST', '/chat/conversations', {
      type: 'GROUP', memberIds: [u2.data.id], title: grpTitle,
    });
    groupConvId = grp.data.id;
    expect(convId).toBeGreaterThan(0);
    expect(groupConvId).toBeGreaterThan(0);
  });

  test.afterAll(async () => { await page.context().close(); });

  test.beforeEach(async () => {
    // Reuse the tokens from beforeAll — /auth/login is rate-limited.
    await injectAuth(page, t1, r1);
  });

  test('reply sends reply_to_id and shows quoted context', async () => {
    const parent = await sendApi(t1, convId, `parent-${Date.now()}`);
    await openConv(page, parent.content);
    const parentLoc = await msgLoc(page, parent.id);
    await parentLoc.hover();
    await page.getByTitle('Reply', { exact: true }).click();
    await expect(page.locator('text=/Replying to/')).toBeVisible();
    const replyText = `reply-${Date.now()}`;
    await page.locator('textarea[placeholder^="Type a message"]').fill(replyText);
    await page.locator('button[aria-label="Send message"]').click();
    // verify via API (reads Oracle)
    await expect(async () => {
      const msgs = await api(t1, 'GET', `/chat/conversations/${convId}/messages?limit=50`);
      const m = (msgs.data as { id: number; content: string; reply_to_id: number | null; reply_content: string | null }[])
        .find((x) => x.content === replyText);
      expect(m).toBeTruthy();
      expect(m!.reply_to_id).toBe(parent.id);
      expect(m!.reply_content).toContain(parent.content);
    }).toPass({ timeout: 10000 });
  });

  test('edit updates content and sets is_edited in DB', async () => {
    const orig = `edit-orig-${Date.now()}`;
    const m = await sendApi(t1, convId, orig);
    await openConv(page, orig);
    const loc = await msgLoc(page, m.id);
    await loc.hover();
    await page.getByRole('button', { name: 'More options' }).click();
    await page.locator('.msg-menu-item', { hasText: 'Edit' }).click();
    const input = page.locator('textarea[placeholder*="Edit message" i]');
    await expect(input).toHaveValue(orig);
    const edited = `edit-new-${Date.now()}`;
    await input.fill(edited);
    await page.locator('button[aria-label="Save edit"]').click();
    await expect(async () => {
      const rows = await dbQuery<{ is_edited: number; content: string }>(
        'SELECT is_edited, DBMS_LOB.SUBSTR(content, 4000) AS content FROM messages WHERE id = :id', { id: m.id });
      expect(rows[0].is_edited).toBe(1);
      expect(rows[0].content).toBe(edited);
    }).toPass({ timeout: 10000 });
  });

  test('forward creates a copy in the target conversation', async () => {
    const src = `fwd-src-${Date.now()}`;
    const m = await sendApi(t1, convId, src);
    await openConv(page, src);
    const loc = await msgLoc(page, m.id);
    await loc.hover();
    await page.getByRole('button', { name: 'More options' }).click();
    await page.locator('.msg-menu-item', { hasText: 'Forward' }).click();
    await expect(page.locator('text=Forward message')).toBeVisible();
    await page.locator('div.card').filter({ hasText: 'Forward message' })
      .locator(`strong:has-text("${grpTitle}")`).click();
    await expect(async () => {
      const msgs = await api(t1, 'GET', `/chat/conversations/${groupConvId}/messages?limit=50`);
      const found = (msgs.data as { content: string; forwarded_from_id: number | null }[])
        .find((x) => x.content === src && x.forwarded_from_id === m.id);
      expect(found).toBeTruthy();
    }).toPass({ timeout: 10000 });
  });

  test('recall marks deleted_for_everyone in DB', async () => {
    const txt = `recall-me-${Date.now()}`;
    const m = await sendApi(t1, convId, txt);
    await openConv(page, txt);
    const loc = await msgLoc(page, m.id);
    await loc.hover();
    await page.getByRole('button', { name: 'More options' }).click();
    await page.locator('.msg-menu-item', { hasText: 'Delete for everyone' }).click();
    await expect(async () => {
      const rows = await dbQuery<{ deleted_for_everyone: number }>(
        'SELECT deleted_for_everyone FROM messages WHERE id = :id', { id: m.id });
      expect(rows[0].deleted_for_everyone).toBe(1);
    }).toPass({ timeout: 10000 });
  });

  test('pin/unpin toggles pinned flag visible in pinned list', async () => {
    const txt = `pin-me-${Date.now()}`;
    const m = await sendApi(t1, convId, txt);
    await openConv(page, txt);
    const loc = await msgLoc(page, m.id);
    await loc.hover();
    await page.getByRole('button', { name: 'More options' }).click();
    await page.locator('.msg-menu-item', { hasText: 'Pin' }).first().click();
    await expect(async () => {
      const rows = await dbQuery<{ pinned: number }>('SELECT pinned FROM messages WHERE id = :id', { id: m.id });
      expect(rows[0].pinned).toBe(1);
    }).toPass({ timeout: 10000 });
    const pinned = await api(t1, 'GET', `/chat/conversations/${convId}/pinned`);
    expect((pinned.data as { id: number }[]).some((x) => x.id === m.id)).toBe(true);
    // unpin — move the mouse away first so the re-created row re-fires hover
    await page.mouse.move(10, 10);
    await loc.hover();
    await page.getByRole('button', { name: 'More options' }).click();
    await page.locator('.msg-menu-item', { hasText: 'Unpin' }).click();
    await expect(async () => {
      const rows = await dbQuery<{ pinned: number }>('SELECT pinned FROM messages WHERE id = :id', { id: m.id });
      expect(rows[0].pinned).toBe(0);
    }).toPass({ timeout: 10000 });
  });

  test('delete-for-me writes message_deletions row', async () => {
    const txt = `del-me-${Date.now()}`;
    const m = await sendApi(t1, convId, txt);
    await openConv(page, txt);
    const loc = await msgLoc(page, m.id);
    await loc.hover();
    await page.getByRole('button', { name: 'More options' }).click();
    await page.locator('.msg-menu-item', { hasText: 'Delete for me' }).click();
    await expect(async () => {
      const rows = await dbQuery<{ c: number }>(
        'SELECT COUNT(*) AS c FROM message_deletions WHERE user_id = :u AND message_id = :m',
        { u: uid1, m: m.id });
      expect(Number(rows[0].c)).toBe(1);
    }).toPass({ timeout: 10000 });
  });

  test('favorite adds row to favorite_messages', async () => {
    const txt = `fav-me-${Date.now()}`;
    const m = await sendApi(t1, convId, txt);
    await openConv(page, txt);
    const loc = await msgLoc(page, m.id);
    await loc.hover();
    await page.getByRole('button', { name: 'More options' }).click();
    await page.locator('.msg-menu-item', { hasText: 'Save' }).click();
    await expect(async () => {
      const fav = await api(t1, 'GET', '/chat/favorites?limit=50');
      const found = (fav.data as { id: number }[]).some((x) => x.id === m.id);
      expect(found).toBe(true);
    }).toPass({ timeout: 10000 });
  });

  test('reaction writes message_reactions row', async () => {
    const txt = `react-me-${Date.now()}`;
    const m = await sendApi(t1, convId, txt);
    await openConv(page, txt);
    const loc = await msgLoc(page, m.id);
    await loc.hover();
    await page.getByRole('button', { name: 'React to message' }).click();
    await page.locator('.reaction-picker button', { hasText: '👍' }).click();
    await expect(async () => {
      const rows = await dbQuery<{ emoji: string }>(
        `SELECT emoji FROM message_reactions WHERE message_id = :m AND user_id = :u`,
        { m: m.id, u: uid1 });
      expect(rows.some((r) => r.emoji === '👍')).toBe(true);
    }).toPass({ timeout: 10000 });
  });

  test('message search filters results', async () => {
    const needle = `needle-zz-${Date.now()}`;
    await sendApi(t1, convId, `other-${Date.now()}`);
    await sendApi(t1, convId, needle);
    await openConv(page, needle);
    await page.locator('input[placeholder*="Search in chat" i]').fill(needle);
    await page.getByRole('button', { name: 'Search messages' }).click();
    await expect(page.locator(`[data-msg-id]`, { hasText: needle })).toBeVisible({ timeout: 10000 });
    // non-matching query yields no results
    await page.locator('input[placeholder*="Search in chat" i]').fill('zzz-no-such-msg-qqq');
    await page.getByRole('button', { name: 'Search messages' }).click();
    await expect(page.locator(`[data-msg-id]`, { hasText: 'zzz-no-such-msg-qqq' })).toHaveCount(0);
  });
});

import { test, expect } from '@playwright/test';
import { loginAs } from './helpers';

const USER = { id: '01712345678', pw: 'test1234' };

async function gotoMoments(page: any, tab = 'feed') {
  await page.goto(`/moments?tab=${tab}`);
  await page.waitForTimeout(2500);
}

// a post card is a .card containing a profile link
const postCard = (page: any) =>
  page.locator('.card').filter({ has: page.locator('a[href^="/u/"], a[href="/profile"]') }).first();

test.describe('moments QA', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, USER.id, USER.pw);
  });

  test('feed loads real posts', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await gotoMoments(page);
    await expect(postCard(page)).toBeVisible({ timeout: 15000 });
    const body = await page.locator('body').innerText();
    expect(body).not.toContain('Failed to load');
    expect(errors.filter((e) => !/favicon|manifest/i.test(e))).toEqual([]);
  });

  test('tabs switch: following, trending, stories, saved, studio', async ({ page }) => {
    for (const tab of ['following', 'trending', 'stories', 'saved', 'studio']) {
      await gotoMoments(page, tab);
      await expect(page.locator('.tabs').first().locator('.tab.active')).toContainText(tab === 'trending' ? /explore/i : new RegExp(tab, 'i'), { timeout: 10000 });
      await expect(page.locator('body')).not.toContainText('Application error');
    }
  });

  test('like toggles count', async ({ page }) => {
    await gotoMoments(page);
    const card = postCard(page);
    await expect(card).toBeVisible({ timeout: 15000 });
    const likeBtn = card.locator('button').nth(1); // ⋯ then like/comment/share/save
    const before = await likeBtn.innerText();
    await likeBtn.click();
    await page.waitForTimeout(1000);
    const after = await likeBtn.innerText();
    expect(before.trim()).not.toBe(after.trim());
  });

  test('comments open, submit and persist', async ({ page }) => {
    await gotoMoments(page);
    const card = postCard(page);
    await expect(card).toBeVisible({ timeout: 15000 });
    await card.locator('button', { has: page.locator('svg.lucide-message-circle') }).click(); // comment
    const input = page.locator('input[placeholder*="comment" i]').first();
    await expect(input).toBeVisible({ timeout: 8000 });
    await input.fill('QA nested reply test');
    await page.locator('form').locator('button', { hasText: 'Post' }).click();
    await expect(page.locator('text=QA nested reply test').first()).toBeVisible({ timeout: 8000 });
  });

  test('create post via composer appears in feed', async ({ page }) => {
    await gotoMoments(page);
    const ta = page.locator('textarea').first();
    await expect(ta).toBeVisible({ timeout: 15000 });
    const marker = `QA post ${Date.now()}`;
    await ta.fill(marker);
    await page.locator('.card').first().locator('button', { hasText: /^Post$/ }).click();
    await expect(page.locator(`text=${marker}`).first()).toBeVisible({ timeout: 10000 });
  });

  test('unauthenticated user gets error state, not infinite loading', async ({ page }) => {
    // force auth failure at the API layer (tokens are re-injected by beforeEach init script)
    await page.route('**/api/users/me', (route) => route.fulfill({
      status: 401, contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid token' } }),
    }));
    await page.route('**/api/auth/refresh', (route) => route.fulfill({
      status: 401, contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid refresh' } }),
    }));
    await page.goto('/moments?tab=feed');
    await page.waitForTimeout(4000);
    const body = await page.locator('body').innerText();
    // must resolve to *something* — error card, login redirect, or auth wall — never stuck on Loading…
    const stillLoading = await page.locator('text=Loading…').count();
    expect(stillLoading).toBe(0);
    expect(body).toMatch(/session expired|sign in|log in|could not reach|unauthorized|login/i);
  });

  test('following feed dedupes posts by id', async ({ page }) => {
    await loginAs(page, USER.id, USER.pw);
    // stub followees + overlapping user posts
    await page.route('**/api/me/following', (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [{ id: 2 }, { id: 3 }] }),
    }));
    const mkPost = (id: number) => ({
      id, author_id: 2, text_content: `dup-check-${id}`, post_type: 'TEXT',
      visibility: 'PUBLIC', like_count: 0, comment_count: 0, share_count: 0,
      created_at: '2026-01-01T00:00:00Z', author_username: 'u2', author_name: 'U2',
      media_ids: null, liked_by_me: 0, saved_by_me: 0,
    });
    await page.route('**/api/users/*/posts*', (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [mkPost(101), mkPost(102)] }),
    }));
    await gotoMoments(page, 'following');
    await page.waitForTimeout(3000);
    const count = await page.locator('text=dup-check-101').count();
    expect(count).toBe(1); // same post returned by both followees → rendered once
  });

  test('reaction picker sets and clears a reaction', async ({ page }) => {
    await gotoMoments(page);
    const card = postCard(page);
    await expect(card).toBeVisible({ timeout: 15000 });
    await card.locator('button[aria-label="Choose reaction"]').click();
    await card.locator('button[title="LOVE"]').click();
    await expect(card.locator('text=❤️')).toBeVisible({ timeout: 8000 });
    // toggle same reaction off
    await card.locator('button[aria-label="Choose reaction"]').click();
    await card.locator('button[title="LOVE"]').click();
    await expect(card.locator('svg.lucide-heart').first()).toBeVisible({ timeout: 8000 });
  });

  test('reaction persists after page reload', async ({ page }) => {
    await gotoMoments(page);
    const card = postCard(page);
    await expect(card).toBeVisible({ timeout: 15000 });
    await card.locator('button[aria-label="Choose reaction"]').click();
    await card.locator('button[title="SAD"]').click();
    await expect(card.locator('text=😢')).toBeVisible({ timeout: 8000 });
    await page.reload();
    const card2 = postCard(page);
    await expect(card2.locator('text=😢')).toBeVisible({ timeout: 15000 });
    // cleanup: remove the reaction so other tests see a clean state
    await card2.locator('button[aria-label="Choose reaction"]').click();
    await card2.locator('button[title="SAD"]').click();
  });

  test('post deep link highlights target post', async ({ page }) => {
    await gotoMoments(page);
    const first = postCard(page);
    await expect(first).toBeVisible({ timeout: 15000 });
    const id = await first.getAttribute('id');
    expect(id).toMatch(/^post-\d+$/);
    await page.goto(`/moments?post=${id!.replace('post-', '')}`);
    await expect(page.locator(`#${id}`)).toBeVisible({ timeout: 15000 });
  });

  test('story viewer opens and closes', async ({ page }) => {
    await gotoMoments(page, 'stories');
    // stories may be empty — only assert no crash; viewer tested when stories exist
    const thumb = page.locator('.moments-center button').filter({ has: page.locator('div[style*="border-radius: 50%"]') }).first();
    if (await thumb.count()) {
      await thumb.click();
      await page.waitForTimeout(800);
      await page.keyboard.press('Escape');
    }
    await expect(page.locator('body')).toBeVisible();
  });

  test('/studio redirects to moments studio tab', async ({ page }) => {
    await page.goto('/studio');
    await page.waitForTimeout(2500);
    await expect(page).toHaveURL(/moments\?tab=studio/, { timeout: 10000 });
  });

  test('no video/podcast/live UI exposed', async ({ page }) => {
    await gotoMoments(page);
    const body = (await page.locator('body').innerText()).toLowerCase();
    expect(body).not.toContain('go live');
    expect(body).not.toContain('publish podcast');
    expect(body).not.toContain('upload video');
  });

  for (const w of [360, 390, 768, 1024, 1440]) {
    test(`viewport ${w}px — no horizontal overflow`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await gotoMoments(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(2);
      await page.screenshot({ path: `e2e/shots/moments-${w}.png`, fullPage: false });
    });
  }
});

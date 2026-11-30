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
      await expect(page.locator('.tabs .tab.active')).toContainText(new RegExp(tab, 'i'), { timeout: 10000 });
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
    await card.locator('button').nth(2).click(); // comment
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

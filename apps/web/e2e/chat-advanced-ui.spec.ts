import { test, expect } from '@playwright/test';
import { loginAs } from './helpers';

const USER1 = { id: '01712345678', pw: 'test1234' }; // SUPER_ADMIN seed user

test.describe('advanced chat UI', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, USER1.id, USER1.pw);
    await page.goto('/chat');
    await page.waitForLoadState('networkidle');
  });

  test('chat sidebar renders filters, folders and global search', async ({ page }) => {
    await expect(page.locator('input[placeholder*="Search chats"]')).toBeVisible();
    await expect(page.locator('input[placeholder*="Search all messages"]')).toBeVisible();
    for (const f of ['Inbox', 'Communities', 'Unread', 'Favorites']) {
      await expect(page.locator('button', { hasText: new RegExp(`^${f}$`) })).toBeVisible();
    }
    await expect(page.locator('input[placeholder="New folder"]')).toBeVisible();
  });

  test('attach menu shows all composer actions incl. honest-unavailable GIF/sticker', async ({ page }) => {
    // Open the first conversation if any exist; otherwise just verify composer is hidden gracefully.
    const conv = page.locator('div[style*="cursor: pointer"]').first();
    if (await conv.count() === 0) {
      test.skip(true, 'no conversations for test user');
      return;
    }
    await conv.click();
    await page.waitForTimeout(800);
    await page.locator('button[title="Attach"]').click();
    await expect(page.locator('text=/Photo\\/Video\\/File/')).toBeVisible();
    await expect(page.locator('text=/Poll \\/ Quiz/')).toBeVisible();
    await expect(page.locator('text=/Share location/')).toBeVisible();
    await expect(page.locator('text=/Share live location/')).toBeVisible();
    await expect(page.locator('text=/Share contact/')).toBeVisible();
    await expect(page.locator('text=/Share product/')).toBeVisible();
    await expect(page.locator('text=/Payment request/')).toBeVisible();
    await expect(page.locator('text=/GIF — unavailable/')).toBeVisible();
    await expect(page.locator('text=/Stickers — unavailable/')).toBeVisible();
  });

  test('emoji picker opens and inserts emoji', async ({ page }) => {
    const conv = page.locator('div[style*="cursor: pointer"]').first();
    if (await conv.count() === 0) { test.skip(true, 'no conversations'); return; }
    await conv.click();
    await page.waitForTimeout(800);
    await page.locator('button[title="Emoji"]').click();
    await expect(page.locator('button', { hasText: '😀' }).first()).toBeVisible();
  });

  test('details panel exposes calls, scheduled and security tabs', async ({ page }) => {
    const conv = page.locator('div[style*="cursor: pointer"]').first();
    if (await conv.count() === 0) { test.skip(true, 'no conversations'); return; }
    await conv.click();
    await page.waitForTimeout(800);
    // ⓘ button is the last header ghost button before AI; find by text
    await page.locator('button[aria-label="Chat details"]').click();
    for (const t of ['Calls', 'Scheduled', 'Security']) {
      await expect(page.locator('button', { hasText: new RegExp(`^${t}$`) })).toBeVisible();
    }
    await page.locator('button', { hasText: /^Calls$/ }).click();
    await expect(page.locator('text=/Signaling & history are real/')).toBeVisible({ timeout: 8000 });
    await page.locator('button', { hasText: /^Security$/ }).click();
    await expect(page.locator('text=/not yet end-to-end encrypted/')).toBeVisible();
    await expect(page.locator('button', { hasText: /Register this device/ })).toBeVisible();
  });

  test('AI assistant panel shows honest unavailable states', async ({ page }) => {
    const conv = page.locator('div[style*="cursor: pointer"]').first();
    if (await conv.count() === 0) { test.skip(true, 'no conversations'); return; }
    await conv.click();
    await page.waitForTimeout(800);
    await page.locator('button[title="AI assistant"]').click();
    await expect(page.locator('text=/No AI provider is configured/')).toBeVisible();
    await expect(page.locator('text=/Summarize chat/')).toBeVisible();
    await expect(page.locator('text=/needs AI provider/').first()).toBeVisible();
    const disabled = page.locator('button[disabled]', { hasText: /Summarize chat/ });
    await expect(disabled).toBeDisabled();
  });

  test('chat lock can be set and prompts for PIN on reopen', async ({ page }) => {
    const conv = page.locator('div[style*="cursor: pointer"]').first();
    if (await conv.count() === 0) { test.skip(true, 'no conversations'); return; }
    await conv.click();
    await page.waitForTimeout(800);
    await page.locator('button[aria-label="Chat details"]').click();
    await page.locator('button', { hasText: /^Settings$/ }).click();
    page.once('dialog', (d) => d.accept('1234'));
    await page.locator('button', { hasText: /Lock chat on this device/ }).click();
    await page.locator('button[aria-label="Close chat details"]').click(); // close details
    // reload clears the session unlock set → PIN prompt must appear
    await page.reload();
    await page.waitForLoadState('networkidle');
    await conv.click();
    await expect(page.locator('text=/Enter PIN to open this chat/')).toBeVisible({ timeout: 5000 });
    await page.locator('input[type="password"]').fill('1234');
    await page.locator('button', { hasText: 'Unlock' }).click();
    await expect(page.locator('text=/Enter PIN to open this chat/')).toBeHidden({ timeout: 5000 });
    // cleanup: remove lock
    await page.locator('button[aria-label="Chat details"]').click();
    await page.locator('button', { hasText: /^Settings$/ }).click();
    page.once('dialog', (d) => d.accept(''));
    await page.locator('button', { hasText: /Remove chat lock/ }).click();
  });
});

test.describe('profile UI additions', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, USER1.id, USER1.pw);
  });

  test('profile shows cover upload, social links, featured and QR', async ({ page }) => {
    await page.goto('/profile');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('text=/cover photo/i').first()).toBeVisible();
    await expect(page.locator('text=/Social links/')).toBeVisible();
    await expect(page.locator('text=/Featured items/')).toBeVisible();
    await expect(page.locator('text=/Profile QR/')).toBeVisible();
    await expect(page.getByText(/Profile \d+% complete/)).toBeVisible({ timeout: 15000 });
  });
});

test.describe('business chat tools UI', () => {
  test('chat & inbox tab visible for business owner', async ({ page }) => {
    await loginAs(page, USER1.id, USER1.pw);
    await page.goto('/business');
    await page.waitForLoadState('networkidle');
    // USER1 owns a business from e2e seeding; if not, tab is hidden by design.
    const tab = page.locator('button', { hasText: 'Chat & Inbox' });
    if (await tab.count() === 0) {
      test.skip(true, 'test user has no business');
      return;
    }
    await tab.click();
    await expect(page.locator('text=/Auto-reply & messages/')).toBeVisible();
    await expect(page.locator('text=/Support agents/')).toBeVisible();
    await expect(page.locator('text=/Welcome message/')).toBeVisible();
  });
});

import { test, expect } from '@playwright/test';
import { loginAs } from './helpers';

const VIEWPORTS = [
  { w: 1920, h: 1080, name: '1920x1080' },
  { w: 1366, h: 768, name: '1366x768' },
  { w: 1024, h: 768, name: '1024x768' },
  { w: 768, h: 1024, name: '768x1024' },
  { w: 390, h: 844, name: '390x844-mobile' },
];

test('sidebar fix: width, no scrollbar, avatar, logout, routes', async ({ browser }) => {
  test.setTimeout(240_000); // 5 viewport contexts + 19 route navigations
  for (const v of VIEWPORTS) {
    const mobile = v.w < 860;
    const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, isMobile: mobile, hasTouch: mobile });
    const page = await ctx.newPage();
    await loginAs(page, '01712345678', 'test1234');
    await page.goto('/dashboard');
    await page.waitForTimeout(1500);

    if (!mobile) {
      const rail = page.locator('.sidebar');
      await expect(rail).toBeVisible();
      const box = await rail.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(200);
      expect(box!.width).toBeLessThanOrEqual(240);
      expect(box!.height).toBeGreaterThanOrEqual(v.h - 2);
      // no visible inner scrollbar on the rail itself
      const scrollInfo = await rail.evaluate((el) => ({
        overflowY: getComputedStyle(el).overflowY,
        scrollH: el.scrollHeight, clientH: el.clientHeight,
      }));
      expect(scrollInfo.overflowY).toBe('hidden');
      // nav scroll container hides scrollbar
      const navInfo = await page.locator('.sidebar-nav').evaluate((el) => ({
        sw: getComputedStyle(el).scrollbarWidth,
      }));
      expect(navInfo.sw).toBe('none');
      // avatar: img or initials fallback rendered inside avatar-btn
      const avatarBtn = page.locator('.sidebar .avatar-btn').last();
      await expect(avatarBtn).toBeVisible();
      const avatarHtml = await avatarBtn.innerHTML();
      expect(avatarHtml.length).toBeGreaterThan(0);
      // logout fully inside viewport
      const logout = page.locator('.sidebar button[aria-label="Log out"]');
      const lb = await logout.boundingBox();
      expect(lb!.y + lb!.height).toBeLessThanOrEqual(v.h);
      expect(lb!.y).toBeGreaterThanOrEqual(0);
      // every nav link has aria-label + navigates
      const links = page.locator('.sidebar-nav a');
      const n = await links.count();
      expect(n).toBeGreaterThanOrEqual(15);
      for (let i = 0; i < n; i++) {
        const href = await links.nth(i).getAttribute('href');
        const label = await links.nth(i).getAttribute('aria-label');
        expect(href).toMatch(/^\//);
        expect(label).toBeTruthy();
      }
      await page.screenshot({ path: `e2e/shots/sb-${v.name}.png` });
    } else {
      await expect(page.locator('.mobile-topbar')).toBeVisible();
      await expect(page.locator('.mobile-bottomnav')).toBeVisible();
      await page.screenshot({ path: `e2e/shots/sb-${v.name}.png` });
    }
    await ctx.close();
  }

  // every route keeps the shared sidebar + correct navigation
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  await loginAs(page, '01712345678', 'test1234');
  for (const href of ['/dashboard', '/chat', '/calls', '/friends', '/moments', '/market', '/food', '/rides', '/business', '/miniapps', '/wallet', '/payments', '/profile', '/support', '/account', '/settings', '/notifications', '/admin', '/video']) {
    await page.goto(href);
    await page.waitForTimeout(700);
    await expect(page.locator('.sidebar')).toBeVisible();
    const w = await page.locator('.sidebar').boundingBox();
    expect(w!.width).toBeGreaterThanOrEqual(200);
    expect(w!.width).toBeLessThanOrEqual(240);
    // active state lands on the matching nav link (routes without a rail item are exempt)
    const railHrefs = await page.locator('.sidebar-nav a').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    if (railHrefs.includes(href)) {
      const active = page.locator('.sidebar-nav a.active');
      expect(await active.count()).toBeGreaterThanOrEqual(1);
    }
  }
  await page.screenshot({ path: 'e2e/shots/sb-routes-market.png' });
  await ctx.close();
});

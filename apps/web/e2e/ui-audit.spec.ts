import { test } from '@playwright/test';
import { loginAs } from './helpers';

const ROUTES = ['/dashboard','/chat','/calls','/friends','/moments','/market','/food','/rides','/business','/miniapps','/wallet','/payments','/profile','/support','/account','/settings','/notifications','/admin','/video'];

test.describe.configure({ timeout: 300000 });
test('desktop audit', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 120)));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('404') && !m.text().includes('favicon')) errors.push(m.text().slice(0, 120)); });
  await loginAs(page, '01712345678', 'test1234');
  for (const r of ROUTES) {
    await page.goto(r);
    await page.waitForTimeout(1200);
    const name = r.replace(/\//g, '_') || '_root';
    await page.screenshot({ path: `e2e/shots/audit-d${name}.png` });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 2) console.log(`OVERFLOW d ${r}: +${overflow}px`);
  }
  console.log('desktop errors:', errors.length ? errors.slice(0, 6) : 'none');
  await ctx.close();
});
test('mobile audit', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 120)));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('404') && !m.text().includes('favicon')) errors.push(m.text().slice(0, 120)); });
  await loginAs(page, '01712345678', 'test1234');
  for (const r of ROUTES) {
    await page.goto(r);
    await page.waitForTimeout(1200);
    const name = r.replace(/\//g, '_') || '_root';
    await page.screenshot({ path: `e2e/shots/audit-m${name}.png` });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 2) console.log(`OVERFLOW m ${r}: +${overflow}px`);
  }
  console.log('mobile errors:', errors.length ? errors.slice(0, 6) : 'none');
  await ctx.close();
});
test('auth pages', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  for (const r of ['/login','/register','/forgot-password']) {
    await page.goto(r); await page.waitForTimeout(900);
    await page.screenshot({ path: `e2e/shots/audit-auth${r.replace(/\//g,'_')}.png` });
  }
  await ctx.close();
});

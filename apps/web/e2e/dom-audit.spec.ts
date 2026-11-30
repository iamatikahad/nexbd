import { test } from '@playwright/test';
import { loginAs } from './helpers';

const ROUTES = ['/dashboard','/chat','/calls','/friends','/moments','/market','/food','/rides','/business','/miniapps','/wallet','/payments','/profile','/support','/account','/settings','/notifications','/admin','/video'];

test.describe.configure({ timeout: 300000 });
for (const [tag, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844, isMobile: true, hasTouch: true }]] as const) {
  test(`dom audit ${tag}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: vp as any });
    const page = await ctx.newPage();
    await loginAs(page, '01712345678', 'test1234');
    for (const r of ROUTES) {
      await page.goto(r);
      await page.waitForTimeout(1100);
      const issues = await page.evaluate(() => {
        const out: string[] = [];
        const vw = document.documentElement.clientWidth;
        // elements overflowing viewport horizontally
        document.querySelectorAll('body *').forEach((el) => {
          const b = el.getBoundingClientRect();
          if (b.width > 0 && (b.right > vw + 4 || b.left < -4)) {
            const cls = (el as HTMLElement).className?.toString().slice(0, 40) || el.tagName;
            out.push(`offscreen:${el.tagName}.${cls}@${Math.round(b.left)}..${Math.round(b.right)}`);
          }
        });
        // clipped text: scrollWidth > clientWidth on text blocks
        document.querySelectorAll('h1,h2,h3,p,td,th,span,a,button,label').forEach((el) => {
          const e = el as HTMLElement;
          if (e.scrollWidth > e.clientWidth + 8 && e.clientWidth > 0 && getComputedStyle(e).overflow !== 'visible') {
            out.push(`clip:${e.tagName} "${e.textContent?.slice(0, 30)}"`);
          }
        });
        // empty cards / zero-size interactive elements
        document.querySelectorAll('button,a.btn').forEach((el) => {
          const b = el.getBoundingClientRect();
          if (b.width === 0 || b.height === 0) out.push(`zero:${(el.textContent || el.getAttribute('aria-label') || '?').slice(0, 30)}`);
        });
        return out.slice(0, 15);
      });
      if (issues.length) console.log(`${tag} ${r}:`, issues.join(' | '));
    }
    await ctx.close();
  });
}

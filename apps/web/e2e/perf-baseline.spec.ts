import { test } from '@playwright/test';
import { loginAs } from './helpers';

const ROUTES = ['/dashboard', '/chat', '/moments', '/market', '/food', '/rides', '/settings'];

test('perf baseline (4x CPU, slow 3G)', async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 400, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8,
  });
  await loginAs(page, '01712345678', 'test1234');
  const results: Record<string, unknown> = {};
  for (const r of ROUTES) {
    const t0 = Date.now();
    await page.goto(r, { waitUntil: 'load', timeout: 90000 }).catch(() => {});
    await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
    const m = await page.evaluate(() => {
      const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
      const paints = performance.getEntriesByType('paint').map((p) => `${p.name}=${Math.round(p.startTime)}`);
      const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      const jsBytes = res.filter((x) => x.name.endsWith('.js')).reduce((a, x) => a + (x.transferSize || 0), 0);
      const imgBytes = res.filter((x) => /\.(png|jpe?g|webp|avif|gif|svg)/.test(x.name)).reduce((a, x) => a + (x.transferSize || 0), 0);
      const apiCalls = res.filter((x) => x.name.includes(':4000/api')).length;
      return {
        domContentLoaded: Math.round(n.domContentLoadedEventEnd),
        loadEvent: Math.round(n.loadEventEnd),
        transferKB: Math.round(res.reduce((a, x) => a + (x.transferSize || 0), 0) / 1024),
        jsKB: Math.round(jsBytes / 1024), imgKB: Math.round(imgBytes / 1024),
        apiCalls, paints,
        heapMB: (performance as any).memory ? Math.round((performance as any).memory.usedJSHeapSize / 1048576) : null,
      };
    });
    results[r] = { wallMs: Date.now() - t0, ...m };
    console.log('PERF', r, JSON.stringify(results[r]));
  }
  console.log('PERFJSON ' + JSON.stringify(results));
});

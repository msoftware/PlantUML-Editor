// Schneller Browser-Check: lädt die App, wartet auf das Rendern und gibt Zuordnungs-Statistik aus.
import { chromium } from '@playwright/test';

const url = process.argv[2] ?? 'http://localhost:5173/';
const text = process.argv[3];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const requests = [];
page.on('request', (r) => requests.push(r.url()));
await page.goto(url);
await page.waitForFunction(() => window.__app && window.__app.svg && window.__app.svgRev === window.__app.rev, null, {
  timeout: 30000,
});
if (text) {
  await page.evaluate((t) => window.__app.store.load(t), text);
  await page.waitForFunction(() => window.__app.svgRev === window.__app.rev, null, { timeout: 30000 });
}
await page.waitForTimeout(300);
const info = await page.evaluate(() => {
  const a = window.__app;
  const m = a.mapping;
  return {
    type: a.type,
    renderMs: Math.round(a.renderMs),
    err: a.renderError,
    items: m ? m.items.size : null,
    lifelines: m ? m.lifelines.length : null,
    unmapped: m ? m.unmapped : null,
    orphans: m ? m.orphans : null,
    kinds: m
      ? Object.fromEntries(
          [...m.items.values()].reduce((acc, i) => acc.set(i.kind, (acc.get(i.kind) ?? 0) + 1), new Map()),
        )
      : null,
    noRect: m ? [...m.items.values()].filter((i) => !i.rect).map((i) => i.id) : null,
  };
});
console.log(JSON.stringify(info, null, 1));
await page.screenshot({ path: process.argv[4] ?? 'browser-check.png' });
const external = requests.filter(
  (u) => !u.startsWith(url.replace(/\/$/, '')) && !u.startsWith('data:') && !u.startsWith('blob:'),
);
console.log('external requests:', external);
console.log(logs.slice(0, 20).join('\n'));
await browser.close();

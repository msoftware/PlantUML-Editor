// Rendert Quelltexte mit der gepinnten Engine in Chromium und gibt Strukturdaten aus.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
const root = path.resolve('node_modules/@plantuml/core');
const srv = http
  .createServer((req, res) => {
    const f = path.join(root, req.url.split('?')[0]);
    if (req.url === '/') {
      res.setHeader('content-type', 'text/html');
      return res.end('<html><body></body></html>');
    }
    if (!fs.existsSync(f)) {
      res.statusCode = 404;
      return res.end();
    }
    res.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
    res.end(fs.readFileSync(f));
  })
  .listen(0);
const port = srv.address().port;
const b = await chromium.launch();
const p = await b.newPage();
await p.goto(`http://localhost:${port}/`);
await p.evaluate(
  () =>
    new Promise((r) => {
      const s = document.createElement('script');
      s.src = '/viz-global.js';
      s.onload = r;
      document.head.appendChild(s);
    }),
);
export async function render(src) {
  return p.evaluate(
    (src) => import('/plantuml.js').then((m) => new Promise((ok, err) => m.renderToString(src.split('\n'), ok, err))),
    src,
  );
}
export const summary = (svg) =>
  [...svg.matchAll(/<g class="(entity|cluster|link)"[^>]*>/g)]
    .map((m) =>
      m[0]
        .replace(/<g class="/, '')
        .replace(/ id="[^"]*"/, '')
        .replace(/>$/, ''),
    )
    .join('\n');
if (process.argv[2]) {
  const tests = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  for (const [name, src] of Object.entries(tests)) {
    try {
      console.log('###', name);
      console.log(summary(await render(src)));
    } catch (e) {
      console.log('ERR', e);
    }
  }
  await b.close();
  srv.close();
}
export async function close() {
  await b.close();
  srv.close();
}

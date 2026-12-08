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
      return res.end('<html><body><div id=o></div></body></html>');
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
p.on('console', (m) => console.log('[c]', m.text()));
await p.goto(`http://localhost:${port}/`);
const src = {
  seq: [
    '@startuml',
    'participant "Order Service" as OS',
    'actor Bob',
    'Alice -> Bob : hi',
    'loop 3x',
    '  Bob --> Alice : ok',
    'end',
    'note right of Bob : n',
    '@enduml',
  ],
  cls: ['@startuml', 'package p {', 'class A {', '  +x : int', '}', '}', 'interface B', 'A --> B : uses', '@enduml'],
};
for (const [k, lines] of Object.entries(src)) {
  const t0 = Date.now();
  const svg = await p.evaluate(async (lines) => {
    await new Promise((r) => {
      const s = document.createElement('script');
      s.src = '/viz-global.js';
      s.onload = r;
      document.head.appendChild(s);
    });
    const m = await import('/plantuml.js');
    return await new Promise((ok, err) => m.renderToString(lines, ok, err));
  }, lines);
  console.log('=====', k, Date.now() - t0, 'ms', svg.length);
  fs.writeFileSync(`${process.env.TEMP}/spike-${k}.svg`, svg);
  console.log(svg.replace(/<defs>.*?<\/defs>/s, '').slice(0, 3500));
}
await b.close();
srv.close();

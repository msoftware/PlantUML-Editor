// Kopiert die gepinnte PlantUML-Engine in die Web-App (gebündelt, kein CDN – NF-10).
import fs from 'node:fs';
import path from 'node:path';
const src = path.resolve('node_modules/@plantuml/core');
const dst = path.resolve('apps/web/public/engine');
fs.mkdirSync(dst, { recursive: true });
for (const f of ['plantuml.js', 'viz-global.js', 'themes.js', 'emoji.js', 'openiconic.js', 'LICENSE']) {
  fs.copyFileSync(path.join(src, f), path.join(dst, f));
}
console.log('Engine kopiert nach', dst);

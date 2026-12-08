// Erzeugt die Screenshots für das Benutzerhandbuch (docs/images). Aufruf:
//   pnpm build && pnpm --filter @puml/web preview --port 4173 &   dann   node scripts/gen-screenshots.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:4173/';
const out = 'docs/images';
fs.mkdirSync(out, { recursive: true });

const SEQ =
  '@startuml\ntitle Bestellung\nactor Kunde\nparticipant Shop\ndatabase DB\n\nKunde -> Shop : Bestellung aufgeben\nactivate Shop\nShop -> DB : Bestand prüfen\nDB --> Shop : verfügbar\nalt verfügbar\n  Shop --> Kunde : Bestätigung\nelse nicht verfügbar\n  Shop --> Kunde : Absage\nend\ndeactivate Shop\n@enduml\n';
const CLS =
  '@startuml\ntitle Domänenmodell\npackage shop {\n  class Kunde {\n    +name : String\n    +email : String\n  }\n  class Bestellung {\n    +datum : Date\n    +summe() : Decimal\n  }\n  interface Zahlung {\n    +zahle(betrag : Decimal)\n  }\n}\nKunde "1" --> "*" Bestellung : gibt auf\nBestellung ..> Zahlung\n@enduml\n';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, locale: 'de-DE' });
await page.goto(url);
await page.waitForFunction(() => window.__app?.svg);

const settled = () =>
  page.waitForFunction(() => {
    const a = window.__app;
    return a.svgRev === a.rev && !a.rendering && (a.type === 'other' || a.mapping);
  });
const load = async (t) => {
  await page.evaluate((x) => window.__app.store.load(x), t);
  await settled();
  await page.waitForTimeout(150);
};
const rectOf = (id) =>
  page.evaluate((id) => {
    const a = window.__app;
    const r = a.mapping.items.get(id).rect;
    const st = a.ix.stage.getBoundingClientRect();
    return { x: st.left + r.x * a.zoom, y: st.top + r.y * a.zoom, w: r.w * a.zoom, h: r.h * a.zoom };
  }, id);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

// 1 Gesamtansicht Sequenzdiagramm
await page.evaluate(() => {
  const a = window.__app;
  a.settings.theme = 'light';
  a.settings.lang = 'de';
});
await load(SEQ);
await shot('01-uebersicht-sequenz');

// 2 Nachricht ausgewählt, Eigenschaften
const m = await rectOf('m:1');
await page.mouse.click(m.x + m.w / 2, m.y + m.h / 2);
await page.waitForTimeout(200);
await shot('02-auswahl-eigenschaften');

// 3 Drag aus der Palette mit Einfügemarke
const item = await page.getByTestId('pal-f-loop').boundingBox();
const target = await rectOf('m:3');
await page.mouse.move(item.x + item.width / 2, item.y + item.height / 2);
await page.mouse.down();
await page.mouse.move(target.x + 40, target.y + target.h + 6, { steps: 15 });
await page.waitForTimeout(150);
await shot('03-drag-aus-palette');
await page.keyboard.press('Escape');
await page.mouse.up();
await settled();

// 4 Klassendiagramm
await load(CLS);
const k = await rectOf('k:shop.Kunde');
await page.mouse.click(k.x + k.w / 2, k.y + 12);
await page.waitForTimeout(200);
await shot('04-klassendiagramm');

// 5 Dunkles Farbschema
await page.evaluate(() => (window.__app.settings.theme = 'dark'));
await page.waitForTimeout(800);
await settled();
await shot('05-dunkel');
await page.evaluate(() => (window.__app.settings.theme = 'light'));
await page.waitForTimeout(500);

// 6 Fehlerzustand: veraltete Grafik bleibt sichtbar, Banner zeigt den Fehler
await load(SEQ);
await page.evaluate(
  (x) => window.__app.store.load(x),
  SEQ.replace('Shop -> DB : Bestand prüfen', 'Shop -> DB : Bestand prüfen\nShop <-> -> DB'),
);
await page.waitForFunction(() => window.__app.problems.length > 0 && !window.__app.rendering);
await page.waitForTimeout(300);
await shot('06-fehlerzustand');

// 7 Exportdialog
await load(SEQ);
await page.getByRole('button', { name: 'Datei' }).click();
await page.getByRole('menuitem', { name: /Export: PNG/ }).click();
await page.waitForTimeout(200);
await shot('07-export-dialog');
await page.keyboard.press('Escape');

// 8 Nur Grafik / Nur Text
await page.evaluate(() => (window.__app.settings.view = 'text'));
await page.waitForTimeout(200);
await shot('08-nur-text');
await page.evaluate(() => (window.__app.settings.view = 'split'));

await browser.close();
console.log('Screenshots in', out);

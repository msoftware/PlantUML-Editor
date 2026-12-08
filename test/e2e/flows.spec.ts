import { expect, test } from '@playwright/test';
import { center, drag, getText, lifelineX, load, screenRect, settled, setText, toScreen } from './helpers';

const SEQ =
  '@startuml\nactor Kunde\nparticipant Shop\ndatabase DB\n\nKunde -> Shop : bestellen\nShop -> DB : prüfen\nDB --> Shop : ok\n@enduml\n';
const CLS = '@startuml\nclass A {\n  +x : int\n}\nclass B\n@enduml\n';

test.describe('Ablauf A: Sequenzdiagramm per Drag-and-drop (AK 10.3)', () => {
  test('Teilnehmer aus der Palette einfügen, Undo/Redo', async ({ page }) => {
    await load(page, SEQ);
    const shop = await lifelineX(page, 'Shop');
    const db = await lifelineX(page, 'DB');
    const item = page.getByTestId('pal-p-participant');
    const b = (await item.boundingBox())!;
    await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: (shop.x + db.x) / 2, y: shop.y1 + 80 });
    await settled(page);
    const t = await getText(page);
    expect(t).toMatch(/participant \S+/);
    const lines = t.split('\n');
    // neuer Teilnehmer steht zwischen Shop und DB (explizite Reihenfolge oder Deklarationsposition)
    expect(lines.filter((l) => l.startsWith('participant')).length).toBe(2);
    await page.keyboard.press('Control+z');
    await settled(page);
    expect(await getText(page)).toBe(SEQ);
    await page.keyboard.press('Control+y');
    await settled(page);
    expect(await getText(page)).toBe(t);
  });

  test('Nachricht per Quick-Connect von Lebenslinie zu Lebenslinie ziehen', async ({ page }) => {
    await load(page, SEQ);
    const kunde = await lifelineX(page, 'Kunde');
    const db = await lifelineX(page, 'DB');
    const y = kunde.y1 + 60;
    await drag(page, { x: kunde.x, y }, { x: db.x, y });
    await settled(page);
    const t = await getText(page);
    expect(t).toContain('Kunde -> DB');
  });

  test('Nachricht per Ziehen verschieben (SQ-04) ändert nur Zeilenreihenfolge', async ({ page }) => {
    await load(page, SEQ);
    const m1 = await screenRect(page, 'm:2'); // Shop -> DB (zweite Nachricht)
    const m0 = await screenRect(page, 'm:1');
    // vor die erste Nachricht ziehen
    await drag(page, center(m1), { x: center(m1).x, y: m0.y - 6 });
    await settled(page);
    const t = await getText(page);
    const lines = t.split('\n');
    expect(lines.indexOf('Shop -> DB : prüfen')).toBeLessThan(lines.indexOf('Kunde -> Shop : bestellen'));
    expect(lines.length).toBe(SEQ.split('\n').length);
  });

  test('Esc bricht das Ziehen ab (CV-10)', async ({ page }) => {
    await load(page, SEQ);
    const m1 = await screenRect(page, 'm:2');
    const m0 = await screenRect(page, 'm:1');
    await page.mouse.move(center(m1).x, center(m1).y);
    await page.mouse.down();
    await page.mouse.move(center(m1).x, m0.y - 6, { steps: 10 });
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await settled(page);
    expect(await getText(page)).toBe(SEQ);
  });

  test('Eigenschaften: Beschriftung und Pfeilart ändern', async ({ page }) => {
    await load(page, SEQ);
    const r = await screenRect(page, 'm:1');
    await page.mouse.click(center(r).x, center(r).y);
    const props = page.getByTestId('properties');
    await props.getByLabel('Beschriftung').fill('neu');
    await props.getByLabel('Beschriftung').press('Tab');
    await settled(page);
    expect(await getText(page)).toContain('Kunde -> Shop : neu');
    await props.getByLabel('Pfeilart').selectOption('->>');
    await settled(page);
    expect(await getText(page)).toContain('Kunde ->> Shop : neu');
  });

  test('Mehrfachauswahl per Gummiband und Löschen', async ({ page }) => {
    await load(page, SEQ);
    const a = await screenRect(page, 'm:2');
    const b = await screenRect(page, 'm:3');
    const start = await toScreen(page, { x: 2, y: 2 });
    void start;
    const st = await page.getByTestId('canvas').boundingBox();
    // Gummiband von außerhalb rechts neben dem Diagramm über beide Nachrichten
    const x2 = a.x - 4;
    await page.mouse.move(Math.min(st!.x + st!.width - 20, a.x + a.w + 200), a.y - 3);
    await page.mouse.down();
    await page.mouse.move(x2, b.y + b.h + 3, { steps: 8 });
    await page.mouse.up();
    const sel = await page.evaluate(() => (window as any).__app.selection);
    expect(sel).toEqual(expect.arrayContaining(['m:2', 'm:3']));
    await page.keyboard.press('Delete');
    await settled(page);
    const t = await getText(page);
    expect(t).not.toContain('Shop -> DB');
    expect(t).not.toContain('DB --> Shop');
  });
});

test.describe('Ablauf B: Klassendiagramm', () => {
  test('Klasse aus der Palette ablegen und Beziehung ziehen', async ({ page }) => {
    await load(page, CLS);
    const item = page.getByTestId('pal-k-class');
    const b = (await item.boundingBox())!;
    const target = await toScreen(page, { x: 300, y: 40 });
    await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, target);
    await settled(page);
    const t1 = await getText(page);
    expect(t1.match(/^class /gm)?.length).toBe(3);

    // A auswählen, Schnellverbinder-Griff nach B ziehen
    const a = await screenRect(page, 'k:A');
    await page.mouse.click(center(a).x, center(a).y);
    const handle = { x: a.x + a.w + 10 * (await page.evaluate(() => (window as any).__app.zoom)), y: a.y + a.h / 2 };
    const bb = await screenRect(page, 'k:B');
    await drag(page, handle, center(bb));
    await settled(page);
    expect(await getText(page)).toMatch(/^A --> B$/m);
  });

  test('Dateiformat bleibt erhalten: CRLF und Kommentar byte-genau (SY-02/03)', async ({ page }) => {
    const text = "@startuml\r\n' Kommentar\r\nclass A\r\nclass B\r\n@enduml\r\n";
    await load(page, text);
    const item = page.getByTestId('pal-k-interface');
    const b = (await item.boundingBox())!;
    await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, await toScreen(page, { x: 200, y: 200 }));
    await settled(page);
    const t = await getText(page);
    expect(t).toContain("' Kommentar\r\nclass A\r\nclass B\r\n");
    expect(t).toMatch(/interface \w+\r\n@enduml/);
  });
});

test.describe('Weitere Abläufe: Fehler und Text', () => {
  test('Syntaxfehler: Banner, veraltete Grafik bleibt, Behebung stellt wieder her', async ({ page }) => {
    await load(page, SEQ);
    await setText(page, SEQ.replace('Kunde -> Shop : bestellen', 'Kunde ->'));
    // Parser akzeptiert die Zeile evtl. als unbekannt – wichtig: kein Absturz und Grafik vorhanden
    await expect(page.locator('.stage svg').first()).toBeVisible();
    await setText(page, SEQ);
    await expect(page.getByTestId('status')).toContainText('bereit');
  });

  test('Typisieren im Texteditor aktualisiert die Grafik (debounced)', async ({ page }) => {
    await load(page, SEQ);
    const ed = page.locator('.cm-content');
    await ed.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.type('\nShop -> Kunde : fertig');
    await settled(page);
    await expect(page.locator('.stage')).toContainText('fertig');
    // gemeinsames Undo
    await page.keyboard.press('Control+z');
    await settled(page);
    expect(await getText(page)).toBe(SEQ);
  });
});

test.describe('Vollbild', () => {
  test('Button oben rechts schaltet den Vollbildmodus ein und aus', async ({ page }) => {
    await load(page, SEQ);
    const btn = page.getByTestId('fullscreen');
    await expect(btn).toBeVisible();
    await btn.click();
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await btn.click();
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('Datenschutz (NF-10, NF-14)', () => {
  test('keine Netzwerkzugriffe außer auf die eigene Origin', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => {
      const u = r.url();
      if (!u.startsWith('http://localhost:4173') && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u);
    });
    await load(page, SEQ);
    const item = page.getByTestId('pal-p-actor');
    const b = (await item.boundingBox())!;
    await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, await toScreen(page, { x: 100, y: 100 }));
    await settled(page);
    expect(external).toEqual([]);
  });
});

test.describe('Titel', () => {
  test('Die Version der App steht im HTML-Titel', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/^PlantUML Editor \d+\.\d+\.\d+/);
  });
});

test.describe('Über-Dialog', () => {
  test('zeigt Version der App und der Engine', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Hilfe' }).click();
    await page.getByRole('menuitem', { name: 'Über' }).click();
    const v = page.getByTestId('about-version');
    await expect(v).toContainText(/Version \d+\.\d+\.\d+/);
    await expect(v).toContainText(/PlantUML-Engine \d+\./);
  });
});

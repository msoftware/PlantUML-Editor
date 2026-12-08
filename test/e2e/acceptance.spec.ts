import { expect, test } from '@playwright/test';
import { center, drag, getText, lifelineX, load, screenRect, settled, setText } from './helpers';

/** Anzahl der Zeilen, die sich zwischen zwei Texten unterscheiden (Zeile für Zeile, gleiche Länge vorausgesetzt). */
function changedLines(a: string, b: string): number {
  const x = a.split('\n');
  const y = b.split('\n');
  const n = Math.max(x.length, y.length);
  let c = 0;
  for (let i = 0; i < n; i++) if (x[i] !== y[i]) c++;
  return c;
}

test.describe('Abnahmekriterien 10.3', () => {
  test('Ablauf A: neues Sequenzdiagramm, 3 Teilnehmer, 5 Nachrichten, Nachricht in neues loop-Fragment', async ({
    page,
  }) => {
    // Vorlage „Sequenzdiagramm (leer)“: ein Teilnehmer als Gerüst
    await load(page, '@startuml\nparticipant Teilnehmer1\n@enduml\n');

    // 2 weitere Teilnehmer aus der Palette (SQ-01) → insgesamt 3
    const item = page.getByTestId('pal-p-participant');
    for (let i = 0; i < 2; i++) {
      const b = (await item.boundingBox())!;
      const stage = (await page.locator('.stage').boundingBox())!;
      await drag(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: stage.x + 80 + i * 60, y: stage.y + 60 });
      await settled(page);
    }
    const names = (await getText(page)).match(/^participant (\S+)/gm) ?? [];
    expect(names.length).toBe(3);

    // 5 Nachrichten per Ziehen zwischen Lebenslinien (SQ-03)
    for (let i = 0; i < 5; i++) {
      const a = await page.evaluate(() => (window as any).__app.mapping.lifelines.map((l: any) => l.name));
      const from = await lifelineX(page, a[i % 2]);
      const to = await lifelineX(page, a[(i % 2) + 1]);
      // am unteren Ende der Lebenslinie ansetzen: die neue Nachricht wird hinten angehängt
      const y = from.y2 - 8;
      await drag(page, { x: from.x, y }, { x: to.x, y });
      await settled(page);
      // SQ-03: die Beschriftung wird sofort inline bearbeitet
      await expect(page.getByTestId('inline-edit')).toBeVisible();
      await page.keyboard.type('Nachricht ' + (i + 1));
      await page.keyboard.press('Enter');
      await settled(page);
    }
    const text = await getText(page);
    expect((text.match(/ -> | --> |->>/g) ?? []).length).toBeGreaterThanOrEqual(5);

    // loop-Fragment anlegen (SQ-06/SQ-08 über Palette) und eine Nachricht hineinziehen (SQ-04)
    const msgIds: string[] = await page.evaluate(() =>
      (window as any).__app.built.model.flat.filter((e: any) => e.kind === 'message').map((e: any) => e.id),
    );
    const last = await screenRect(page, msgIds[msgIds.length - 1]);
    const loop = (await page.getByTestId('pal-f-loop').boundingBox())!;
    await drag(
      page,
      { x: loop.x + loop.width / 2, y: loop.y + loop.height / 2 },
      { x: last.x + 30, y: last.y + last.h + 8 },
    );
    await settled(page);
    expect(await getText(page)).toMatch(/^loop\b/m);
    const frag: string = await page.evaluate(
      () => (window as any).__app.built.model.flat.find((e: any) => e.kind === 'fragment').id,
    );
    const fr = await screenRect(page, frag);
    const first = await screenRect(page, msgIds[0]);
    await drag(page, center(first), center(fr));
    await settled(page);

    const final = await getText(page);
    const lines = final.split('\n');
    const li = lines.findIndex((l) => /^loop\b/.test(l));
    const ei = lines.findIndex((l, i) => i > li && /^end\b/.test(l));
    expect(li).toBeGreaterThan(0);
    expect(ei).toBeGreaterThan(li + 1); // mindestens eine Nachricht im loop
    expect(await page.evaluate(() => (window as any).__app.problems.length)).toBe(0);
    await expect(page.getByTestId('status')).toContainText('bereit');
  });

  test('Ablauf B: handgeschriebene Klassendatei mit Kommentaren und !include – nur betroffene Zeilen ändern sich', async ({
    page,
  }) => {
    const src = [
      '@startuml',
      "' Domänenmodell – nicht anfassen",
      '!include common.iuml',
      'package a {',
      '  class Kunde',
      '}',
      'package b {',
      '  class Lager',
      '}',
      'class Artikel   ',
      "' Beziehungen",
      'Kunde --> Artikel',
      'Lager --> Artikel',
      '@enduml',
      '',
    ].join('\n');
    await load(page, src);

    // Klasse „Artikel“ in Paket b ziehen (CL-02)
    const art = await screenRect(page, 'k:Artikel');
    const pkg = await screenRect(page, 'c:2');
    await drag(page, center(art), { x: pkg.x + pkg.w / 2, y: pkg.y + pkg.h - 6 });
    await settled(page);
    const afterMove = await getText(page);
    expect(afterMove).toMatch(/package b \{[\s\S]*class Artikel/);

    // Beziehung umhängen (CL-06/CL-07): Kunde --> Artikel wird zu Kunde --> Lager
    await page.evaluate(() => {
      const app = (window as any).__app;
      const rel = app.built.model.flat.find((e: any) => e.kind === 'relation');
      app.run({ domain: 'class', cmd: { type: 'ReconnectRelation', id: rel.id, end: 'to', target: 'Lager' } });
    });
    await settled(page);
    const final = await getText(page);
    expect(final).toContain("' Domänenmodell – nicht anfassen");
    expect(final).toContain('!include common.iuml');
    expect(final).toContain("' Beziehungen");
    expect(final).toMatch(/Kunde --> (b\.)?Lager/);
    // Der „Git-Diff“: nur Verschieben (zwei Zeilen: entfernt/eingefügt) und die umgehängte Beziehung
    const before = src.split('\n').filter((l) => !final.split('\n').includes(l));
    const added = final.split('\n').filter((l) => !src.split('\n').includes(l));
    expect(before.length).toBeLessThanOrEqual(3);
    expect(added.length).toBeLessThanOrEqual(3);
    expect(changedLines(src, final)).toBeGreaterThan(0);
  });

  test('Ablauf C: Nachricht im Text, in der Grafik wählen und umbenennen, drei Undo-Schritte stellen den Text exakt her', async ({
    page,
  }) => {
    const src = '@startuml\nparticipant A\nparticipant B\nA -> B : eins\n@enduml\n';
    await load(page, src);

    // 1) Im Texteditor eine Nachricht hinzufügen
    await page.locator('.cm-line', { hasText: 'A -> B : eins' }).click();
    await page.keyboard.press('End');
    await page.keyboard.type('\nB --> A : zwei');
    await settled(page);
    expect(await getText(page)).toContain('B --> A : zwei');

    // 2) In der Grafik auswählen und umbenennen (Eigenschaften)
    const r = await screenRect(page, 'm:2');
    await page.mouse.click(center(r).x, center(r).y);
    const props = page.getByTestId('properties');
    await props.getByLabel('Beschriftung').fill('zwei-neu');
    await props.getByLabel('Beschriftung').press('Tab');
    await settled(page);
    expect(await getText(page)).toContain('B --> A : zwei-neu');

    // 3) Pfeilart ändern
    await props.getByLabel('Pfeilart').selectOption('->>');
    await settled(page);
    expect(await getText(page)).toContain('B ->> A : zwei-neu');

    // drei Undo-Schritte
    await page.getByTestId('canvas').focus();
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Control+z');
      await settled(page);
    }
    expect(await getText(page)).toBe(src);
  });

  test('Ablauf D: Syntaxfehler – Grafik bleibt sichtbar und veraltet, Fehler markiert, nach Korrektur wieder bearbeitbar', async ({
    page,
  }) => {
    const ok = '@startuml\nparticipant A\nparticipant B\nA -> B : eins\n@enduml\n';
    await load(page, ok);
    await expect(page.locator('.stage svg').first()).toBeVisible();

    // Fehler eintippen: ein nie geschlossenes Fragment
    await page.locator('.cm-line', { hasText: 'A -> B : eins' }).click();
    await page.keyboard.press('End');
    await page.keyboard.type('\nalt kaputt');
    await page.waitForFunction(() => (window as any).__app.problems.length > 0 || (window as any).__app.stale);
    await expect(page.locator('.stage svg').first()).toBeVisible();
    await expect(page.locator('.banner.err')).toBeVisible();
    await expect(page.locator('.cm-lintRange, .cm-lintRange-error').first()).toBeAttached();
    expect(await page.evaluate(() => (window as any).__app.interactive)).toBe(false);

    // Korrektur
    await page.keyboard.type('\nend');
    await settled(page);
    await page.waitForFunction(() => (window as any).__app.problems.length === 0);
    await expect(page.getByTestId('status')).toContainText('bereit');
    expect(await page.evaluate(() => (window as any).__app.interactive)).toBe(true);
    // wieder grafisch bearbeitbar
    const r = await screenRect(page, 'm:1');
    await page.mouse.click(center(r).x, center(r).y);
    expect(await page.evaluate(() => (window as any).__app.selection)).toEqual(['m:1']);
  });

  test('Ablauf D (Variante): erst Syntaxfehler per setText, dann Korrektur', async ({ page }) => {
    const ok = '@startuml\nparticipant A\nparticipant B\nA -> B : eins\n@enduml\n';
    await load(page, ok);
    await setText(page, ok.replace('@enduml', 'alt x\n@enduml'));
    expect(await page.evaluate(() => (window as any).__app.interactive)).toBe(false);
    await setText(page, ok);
    expect(await page.evaluate(() => (window as any).__app.interactive)).toBe(true);
  });
});

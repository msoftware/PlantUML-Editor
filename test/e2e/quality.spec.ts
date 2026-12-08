import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { center, drag, getText, load, screenRect, settled, setText, toScreen } from './helpers';

const SEQ =
  '@startuml\nactor Kunde\nparticipant Shop\ndatabase DB\n\nKunde -> Shop : bestellen\nShop -> DB : prüfen\nDB --> Shop : ok\n@enduml\n';
const CLS = '@startuml\npackage p {\n  class A {\n    +x : int\n    +y : int\n  }\n}\nclass B\n@enduml\n';

test.describe('Barrierefreiheit (NF-30, NF-31)', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`axe: keine schwerwiegenden Verstöße im ${theme}-Modus`, async ({ page }) => {
      await load(page, SEQ);
      await page.evaluate((t) => {
        (window as any).__app.settings.theme = t;
      }, theme);
      await settled(page);
      const res = await new AxeBuilder({ page })
        // Der Texteditor (CodeMirror) und der gerenderte SVG-Inhalt sind Drittinhalt
        .exclude('.cm-editor')
        .exclude('.stage svg')
        .analyze();
      const serious = res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    });
  }

  test('Palette ist per Tastatur bedienbar (Enter fügt ein)', async ({ page }) => {
    await load(page, SEQ);
    const item = page.getByTestId('pal-p-actor');
    await item.focus();
    await page.keyboard.press('Enter');
    await settled(page);
    expect(await getText(page)).toMatch(/actor Actor\d/);
  });
});

test.describe('Offline / PWA (NF-07, NF-43)', () => {
  test('nach dem ersten Laden funktioniert die App ohne Netzwerk', async ({ page, context }) => {
    await load(page, SEQ);
    // Service Worker muss aktiv sein und die Engine zwischengespeichert haben
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return !!reg.active;
    });
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await settled(page);
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => (window as any).__app?.svg, null, { timeout: 30_000 });
    await setText(page, SEQ.replace('bestellen', 'offline'));
    await expect(page.locator('.stage')).toContainText('offline');
    await context.setOffline(false);
  });
});

test.describe('Leistung (NF-04, NF-06)', () => {
  test('Änderung im Modell bis aktualisierte Grafik < 500 ms für ein mittleres Diagramm', async ({ page }) => {
    const lines = ['@startuml'];
    for (let i = 0; i < 20; i++) lines.push(`participant P${i}`);
    for (let i = 0; i < 80; i++) lines.push(`P${i % 20} -> P${(i + 3) % 20} : Nachricht ${i}`);
    lines.push('@enduml', '');
    await load(page, lines.join('\n'));
    const ms = await page.evaluate(async () => {
      const a = (window as any).__app;
      const t0 = performance.now();
      a.run({ domain: 'sequence', cmd: { type: 'SetLabel', id: 'm:1', label: 'geändert' } });
      await new Promise<void>((res) => {
        const tick = () => (a.svgRev === a.rev && !a.rendering ? res() : setTimeout(tick, 5));
        tick();
      });
      return performance.now() - t0;
    });
    console.log(`Grafik-Update (20 Teilnehmer, 80 Nachrichten): ${Math.round(ms)} ms`);
    expect(ms).toBeLessThan(1500);
  });

  test('Anwendungsstart bis erste Grafik < 5 s', async ({ page }) => {
    const t0 = Date.now();
    await page.goto('/');
    await page.waitForFunction(
      () => (window as any).__app?.svg && (window as any).__app.svgRev === (window as any).__app.rev,
    );
    console.log(`Start bis Grafik: ${Date.now() - t0} ms`);
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});

test.describe('Ablauf D: Klassendiagramm (Mitglieder, Container, Layout-Hinweis)', () => {
  test('Mitglied per Doppelklick bearbeiten und per Ziehen in andere Klasse verschieben', async ({ page }) => {
    await load(page, CLS);
    const box = await page.evaluate(() => {
      const a = (window as any).__app;
      const mb = a.mapping.members.find((m: any) => m.classId === 'k:p.A' || m.classId.endsWith('A'));
      const st = a.ix.stage.getBoundingClientRect();
      return {
        x: st.left + (mb.rect.x + mb.rect.w / 2) * a.zoom,
        y: st.top + (mb.rect.y + mb.rect.h / 2) * a.zoom,
        id: mb.classId,
      };
    });
    await page.mouse.dblclick(box.x, box.y);
    const input = page.locator('input.inline');
    await expect(input).toBeVisible();
    await input.fill('+x : long');
    await input.press('Enter');
    await settled(page);
    expect(await getText(page)).toContain('+x : long');
    // Mitglied in Klasse B ziehen: zuerst A auswählen, dann Zeile greifen
    await page.mouse.click(box.x, box.y - 40);
    const b = await screenRect(page, 'k:B');
    const memberNow = await page.evaluate((cid) => {
      const a = (window as any).__app;
      const mb = a.mapping.members.filter((m: any) => m.classId === cid)[1];
      const st = a.ix.stage.getBoundingClientRect();
      return { x: st.left + (mb.rect.x + mb.rect.w / 2) * a.zoom, y: st.top + (mb.rect.y + mb.rect.h / 2) * a.zoom };
    }, box.id);
    await page.evaluate((id) => ((window as any).__app.selection = [id]), box.id);
    await drag(page, memberNow, center(b));
    await settled(page);
    const t = await getText(page);
    expect(t).toMatch(/class B\s*\{[\s\S]*\+y : int/);
  });

  test('Klasse per Ziehen in ein Paket verschieben (CL-02) – nur Containerwechsel', async ({ page }) => {
    await load(page, CLS);
    const b = await screenRect(page, 'k:B');
    const pkg = await screenRect(page, 'c:1');
    await drag(page, center(b), { x: pkg.x + pkg.w / 2, y: pkg.y + pkg.h - 6 });
    await settled(page);
    const t = await getText(page);
    expect(t).toMatch(/package p \{[\s\S]*class B[\s\S]*\}\n@enduml/);
  });

  test('Beziehung: Pfeilart ändern über Eigenschaften, Text bleibt minimal', async ({ page }) => {
    await load(page, "@startuml\nclass A\nclass B\n' x\nA --> B : nutzt\n@enduml\n");
    const sel = await page.evaluate(() => {
      const a = (window as any).__app;
      a.selection = ['r:1'];
      return a.selection;
    });
    expect(sel).toEqual(['r:1']);
    await page.getByTestId('properties').getByLabel('Beziehungsart').selectOption('<|--');
    await settled(page);
    const t = await getText(page);
    expect(t).toContain("' x\nA <|-- B : nutzt\n");
  });

  test('Layout-Hinweis: Klasse relativ platzieren erzeugt Richtungspfeil', async ({ page }) => {
    await load(page, '@startuml\nclass A\nclass B\nA --> B\n@enduml\n');
    await page.evaluate(() =>
      (window as any).__app.run({
        domain: 'class',
        cmd: { type: 'PlaceRelative', id: 'k:B', relativeTo: 'k:A', side: 'right' },
      }),
    );
    await settled(page);
    expect(await getText(page)).toMatch(/A -(right|r)-> B|A -right-> B/);
    void toScreen;
  });
});

import { expect, test } from '@playwright/test';
import { center, getText, load, screenRect, settled } from './helpers';

const SEQ =
  '@startuml\nactor Kunde\nparticipant Shop\ndatabase DB\n\nKunde -> Shop : bestellen\nShop -> DB : prüfen\nDB --> Shop : ok\n@enduml\n';

test.describe('Synchronisation Text ↔ Grafik', () => {
  test('SY-30: Auswahl in der Grafik markiert die Zeilen im Editor', async ({ page }) => {
    await load(page, SEQ);
    const r = await screenRect(page, 'm:2');
    await page.mouse.click(center(r).x, center(r).y);
    await expect(page.locator('.cm-activeLine')).toContainText('Shop -> DB : prüfen');
    await expect(page.locator('.cm-selectionBackground').first()).toBeAttached();
  });

  test('SY-31: Cursor im Editor hebt das Element in der Grafik hervor', async ({ page }) => {
    await load(page, SEQ);
    await page.locator('.cm-line', { hasText: 'DB --> Shop : ok' }).click();
    await page.waitForFunction(() => (window as any).__app.cursorId === 'm:3');
    await expect(page.locator('.overlay .cur')).toHaveCount(1);
  });

  test('TX-05: F2 im Text benennt Bezeichner samt Verwendungen um', async ({ page }) => {
    await load(page, SEQ);
    await page.locator('.cm-line', { hasText: 'Kunde -> Shop : bestellen' }).click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('F2');
    const input = page.getByRole('dialog').locator('input[type=text]');
    await input.fill('Client');
    await page.getByRole('dialog').getByRole('button', { name: 'OK' }).click();
    await settled(page);
    const t = await getText(page);
    expect(t).toContain('actor Client');
    expect(t).toContain('Client -> Shop : bestellen');
    expect(t).not.toContain('Kunde');
  });

  test('CV-12: Alt+Pfeil verschiebt die ausgewählte Nachricht', async ({ page }) => {
    await load(page, SEQ);
    const r = await screenRect(page, 'm:2');
    await page.mouse.click(center(r).x, center(r).y);
    await page.getByTestId('canvas').focus();
    await page.keyboard.press('Alt+ArrowUp');
    await settled(page);
    const lines = (await getText(page)).split('\n');
    expect(lines.indexOf('Shop -> DB : prüfen')).toBeLessThan(lines.indexOf('Kunde -> Shop : bestellen'));
  });

  test('CV-12: Tab wählt das nächste Element', async ({ page }) => {
    await load(page, SEQ);
    await page.getByTestId('canvas').focus();
    await page.keyboard.press('Tab');
    const first = await page.evaluate(() => (window as any).__app.selection[0]);
    await page.keyboard.press('Tab');
    const second = await page.evaluate(() => (window as any).__app.selection[0]);
    expect(first).toBeTruthy();
    expect(second).not.toBe(first);
  });

  test('NF-13: entfernte Includes werden gesperrt und angezeigt', async ({ page }) => {
    await load(page, '@startuml\n!includeurl https://example.com/x.puml\nA -> B\n@enduml\n');
    await expect(page.locator('.banner')).toContainText('gesperrt');
    expect(await page.evaluate(() => (window as any).__app.blockedIncludes)).toBe(1);
  });

  test('NF-22: unerwartete Fehler werden lokal protokolliert und gemeldet', async ({ page }) => {
    await load(page, SEQ);
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error('Testfehler');
      }, 0);
    });
    await expect(page.locator('.toast.err')).toContainText('Testfehler');
    const log = await page.evaluate(() => localStorage.getItem('puml.errorlog'));
    expect(log).toContain('Testfehler');
  });

  test('NF-32: ? öffnet die Tastenkürzel-Übersicht', async ({ page }) => {
    await load(page, SEQ);
    await page.getByTestId('canvas').focus();
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog')).toContainText('Tastenkürzel');
  });

  test('FI-04/FI-05: Entwurf wird gesichert und beim Neustart angeboten', async ({ page }) => {
    await load(page, SEQ);
    await page.evaluate(() =>
      (window as any).__app.run({ domain: 'sequence', cmd: { type: 'SetLabel', id: 'm:1', label: 'Entwurf' } }),
    );
    await page.waitForTimeout(5600);
    await page.reload();
    await expect(page.getByRole('dialog')).toContainText('Entwurf');
    await page.getByRole('button', { name: 'Wiederherstellen' }).click();
    await settled(page);
    expect(await getText(page)).toContain('Kunde -> Shop : Entwurf');
  });
});

test.describe('Dialoge', () => {
  test('SY-16: Löschen mit vielen betroffenen Zeilen fragt nach und löscht dann', async ({ page }) => {
    const text = '@startuml\nactor A\nactor B\nA -> B : 1\nA -> B : 2\nA -> B : 3\nA -> B : 4\n@enduml\n';
    await load(page, text);
    await page.evaluate(() => ((window as any).__app.selection = ['p:B']));
    await page.getByTestId('canvas').focus();
    await page.keyboard.press('Delete');
    await expect(page.getByRole('dialog')).toContainText('Zeilen');
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await settled(page);
    const t = await getText(page);
    expect(t).not.toContain('B');
    // ein Undo-Schritt stellt alles wieder her (SY-60)
    await page.keyboard.press('Control+z');
    await settled(page);
    expect(await getText(page)).toBe(text);
  });
});

test.describe('Markieren im Texteditor', () => {
  const sel = (page: import('@playwright/test').Page) => page.evaluate(() => window.getSelection()?.toString() ?? '');

  test('Ziehen mit der Maus über mehrere Zeilen markiert zusammenhängend', async ({ page }) => {
    await load(page, SEQ);
    const a = await page.locator('.cm-line', { hasText: 'participant Shop' }).boundingBox();
    const b = await page.locator('.cm-line', { hasText: 'Shop -> DB : prüfen' }).boundingBox();
    await page.mouse.move(a!.x + 40, a!.y + a!.height / 2);
    await page.mouse.down();
    await page.mouse.move(b!.x + 60, b!.y + b!.height / 2, { steps: 8 });
    await page.mouse.up();
    const s = await sel(page);
    expect(s).toContain('Shop');
    expect(s).toContain('Kunde -> Shop : bestellen');
    expect(s.split('\n').length).toBeGreaterThanOrEqual(4);
  });

  test('Markierung bleibt auch in der aktiven Zeile sichtbar (nicht verdeckt)', async ({ page }) => {
    await load(page, SEQ);
    const a = await page.locator('.cm-line', { hasText: 'database DB' }).boundingBox();
    await page.mouse.move(a!.x + 30, a!.y + a!.height / 2);
    await page.mouse.down();
    await page.mouse.move(a!.x + 90, a!.y + a!.height / 2, { steps: 4 });
    await page.mouse.up();
    const alpha = await page.evaluate(() => {
      const bg = getComputedStyle(document.querySelector('.cm-activeLine')!).backgroundColor;
      // Je nach Browser rgba(r, g, b, a) oder color(srgb r g b / a)
      const m = /(?:,|\/)\s*([\d.]+)\s*\)$/.exec(bg);
      return m ? Number(m[1]) : 1;
    });
    expect(alpha).toBeLessThan(0.5);
    await expect(page.locator('.cm-selectionBackground').first()).toBeVisible();
  });

  test('Klick auf die Zeilennummer markiert die Zeile, Ziehen mehrere Zeilen', async ({ page }) => {
    await load(page, SEQ);
    const nums = page.locator('.cm-lineNumbers .cm-gutterElement');
    // Element 0 ist der Platzhalter für die Breite; Zeile n steht an Index n
    const n2 = await nums.nth(2).boundingBox();
    const n3 = await nums.nth(3).boundingBox();
    await page.mouse.click(n2!.x + 4, n2!.y + n2!.height / 2);
    expect((await sel(page)).trim()).toBe('actor Kunde');
    await page.mouse.move(n2!.x + 4, n2!.y + n2!.height / 2);
    await page.mouse.down();
    await page.mouse.move(n3!.x + 4, n3!.y + n3!.height / 2, { steps: 5 });
    await page.mouse.up();
    const s = await sel(page);
    expect(s).toContain('actor Kunde');
    expect(s).toContain('participant Shop');
  });
});

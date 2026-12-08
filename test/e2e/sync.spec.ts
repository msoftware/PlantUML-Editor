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

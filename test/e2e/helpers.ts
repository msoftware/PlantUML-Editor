import type { Page } from '@playwright/test';

export interface Pt {
  x: number;
  y: number;
}

/** Lädt die App, setzt einen Text und wartet, bis Grafik und Zuordnung aktuell sind. */
export async function load(page: Page, text: string): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__app?.svg);
  await setText(page, text);
}

export async function setText(page: Page, text: string): Promise<void> {
  await page.evaluate((t) => (window as any).__app.store.load(t), text);
  await settled(page);
}

export async function settled(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const a = (window as any).__app;
    return a.svgRev === a.rev && !a.rendering && (a.type === 'other' || a.mapping);
  });
  await page.waitForTimeout(50);
}

export const getText = (page: Page): Promise<string> => page.evaluate(() => (window as any).__app.store.getText());

/** Mittelpunkt (oder Position) eines Modellelements in Bildschirmkoordinaten. */
export async function screenRect(page: Page, id: string): Promise<{ x: number; y: number; w: number; h: number }> {
  const r = await page.evaluate((id) => {
    const a = (window as any).__app;
    const it = a.mapping.items.get(id);
    if (!it?.rect) return null;
    const st = a.ix.stage.getBoundingClientRect();
    const z = a.zoom;
    return { x: st.left + it.rect.x * z, y: st.top + it.rect.y * z, w: it.rect.w * z, h: it.rect.h * z };
  }, id);
  if (!r) throw new Error('Kein Rechteck für ' + id);
  return r;
}

/** SVG-Koordinate → Bildschirm. */
export async function toScreen(page: Page, p: Pt): Promise<Pt> {
  return page.evaluate((p) => {
    const a = (window as any).__app;
    const st = a.ix.stage.getBoundingClientRect();
    return { x: st.left + p.x * a.zoom, y: st.top + p.y * a.zoom };
  }, p);
}

export async function lifelineX(page: Page, name: string): Promise<{ x: number; y1: number; y2: number }> {
  return page.evaluate((name) => {
    const a = (window as any).__app;
    const l = a.mapping.lifelines.find((x: any) => x.name === name);
    const st = a.ix.stage.getBoundingClientRect();
    return { x: st.left + l.x * a.zoom, y1: st.top + l.y1 * a.zoom, y2: st.top + l.y2 * a.zoom };
  }, name);
}

export async function drag(page: Page, from: Pt, to: Pt, steps = 12): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 6, from.y + 6, { steps: 2 });
  await page.mouse.move(to.x, to.y, { steps });
  await page.mouse.up();
}

export const center = (r: { x: number; y: number; w: number; h: number }): Pt => ({
  x: r.x + r.w / 2,
  y: r.y + r.h / 2,
});

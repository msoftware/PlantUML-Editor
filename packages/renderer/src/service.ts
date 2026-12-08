import { sanitizeSvg } from './sanitize';
import type { RenderOptions, RenderResult, Renderer } from './types';

/**
 * Render Service: genau ein Backend aktiv, nur das Ergebnis des neuesten Auftrags zählt (SY-22).
 * Veraltete Aufträge liefern `null`.
 */
export class RenderService {
  private latest = 0;
  constructor(private backend: Renderer) {}

  setBackend(r: Renderer): void {
    this.backend.dispose();
    this.backend = r;
  }
  get kind() {
    return this.backend.kind;
  }

  async render(lines: string[], opts?: RenderOptions): Promise<RenderResult | null> {
    const my = ++this.latest;
    const t0 = performance.now();
    const r = await this.backend.render(lines, opts);
    if (my !== this.latest) return null;
    return { svg: sanitizeSvg(r.svg), error: r.error, ms: performance.now() - t0 };
  }
}

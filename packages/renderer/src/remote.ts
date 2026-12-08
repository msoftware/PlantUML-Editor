import { parseEngineError } from './engine-error';
import { encodePlantUml } from './encode';
import type { RenderError, RenderOptions, Renderer } from './types';

/**
 * Optionaler Render-Server (z. B. plantuml/plantuml-server). Die URL ist frei konfigurierbar.
 * Hinweis CORS: Der Standard-Server sendet keine CORS-Header. Dann hilft ein Reverse-Proxy
 * (gleiche Origin oder Access-Control-Allow-Origin), siehe docs/benutzerhandbuch.md.
 */
export class RemoteRenderer implements Renderer {
  readonly kind = 'remote' as const;
  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs = 20_000,
  ) {}

  async render(lines: string[], _opts: RenderOptions = {}): Promise<{ svg: string; error?: RenderError }> {
    const text = lines.join('\n');
    const base = this.baseUrl.replace(/\/+$/, '');
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      const encoded = encodePlantUml(text);
      let res: Response;
      if (base.length + encoded.length < 4000) {
        res = await fetch(`${base}/svg/${encoded}`, { signal: ctl.signal, mode: 'cors' });
      } else {
        res = await fetch(`${base}/svg`, {
          method: 'POST',
          body: text,
          headers: { 'content-type': 'text/plain;charset=UTF-8' },
          signal: ctl.signal,
          mode: 'cors',
        });
      }
      const svg = await res.text();
      if (!res.ok && !svg.includes('<svg')) throw new Error(`Server antwortete mit HTTP ${res.status}`);
      return { svg, error: parseEngineError(svg) ?? parseServerError(svg) };
    } catch (e) {
      if (e instanceof TypeError) {
        throw new Error(
          `Der Render-Server ${base} ist nicht erreichbar. Mögliche Ursachen: falsche URL, Server nicht gestartet oder fehlende CORS-Freigabe (Access-Control-Allow-Origin). Ein Reverse-Proxy auf derselben Origin umgeht CORS.`,
        );
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }
  dispose(): void {}
}

/** Der Java-Server meldet Fehler als SVG mit „Syntax Error?“ und Zeilennummer. */
function parseServerError(svg: string): RenderError | undefined {
  if (!/Syntax Error\?/.test(svg)) return undefined;
  const line = /line (\d+)/i.exec(svg)?.[1];
  return { message: 'Syntax Error?', line: line ? Math.max(0, Number(line) - 1) : undefined };
}

import { parseEngineError } from './engine-error';
import type { RenderError, RenderOptions, Renderer } from './types';

interface Pending {
  resolve: (r: { svg: string; error?: RenderError }) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Lokale PlantUML-Engine (TeaVM-Build) in einem versteckten, same-origin iframe.
 * Das iframe hat ein eigenes DOM (die Engine braucht eins) und blockiert den UI-Thread der
 * Hauptseite nicht. Bei Hängern (Timeout, NF-21) wird das iframe verworfen und neu gestartet.
 */
export class IframeRenderer implements Renderer {
  readonly kind = 'local' as const;
  private frame: HTMLIFrameElement | null = null;
  private ready: Promise<void> | null = null;
  private pending = new Map<number, Pending>();
  private seq = 0;
  private onMessage = (ev: MessageEvent) => this.handle(ev);
  restarts = 0;

  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs = 10_000,
  ) {
    window.addEventListener('message', this.onMessage);
  }

  /** Engine laden (lazy, NF-07). */
  start(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = new Promise<void>((resolve, reject) => {
      const f = document.createElement('iframe');
      f.setAttribute('aria-hidden', 'true');
      f.tabIndex = -1;
      f.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
      f.src = `${this.baseUrl}frame.html`;
      this.frame = f;
      const t = setTimeout(() => reject(new Error('Die Render-Engine konnte nicht geladen werden (Timeout)')), 30_000);
      this.readyResolve = () => {
        clearTimeout(t);
        resolve();
      };
      f.addEventListener('error', () => reject(new Error('Die Render-Engine konnte nicht geladen werden')));
      document.body.appendChild(f);
    });
    this.ready.catch(() => {
      this.ready = null;
    });
    return this.ready;
  }
  private readyResolve: (() => void) | null = null;

  private handle(ev: MessageEvent) {
    if (!this.frame || ev.source !== this.frame.contentWindow || ev.origin !== location.origin) return;
    const d = ev.data as { ready?: boolean; id?: number; svg?: string; error?: string };
    if (d.ready) {
      this.readyResolve?.();
      return;
    }
    if (d.id === undefined) return;
    const p = this.pending.get(d.id);
    if (!p) return;
    clearTimeout(p.timer);
    this.pending.delete(d.id);
    if (d.error !== undefined) p.resolve({ svg: '', error: { message: d.error } });
    else p.resolve({ svg: d.svg ?? '', error: parseEngineError(d.svg ?? '') });
  }

  async render(lines: string[], opts: RenderOptions = {}) {
    await this.start();
    const id = ++this.seq;
    return new Promise<{ svg: string; error?: RenderError }>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.restart();
        reject(new Error('Die Render-Engine antwortet nicht (Timeout 10 s) und wurde neu gestartet.'));
      }, this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.frame!.contentWindow!.postMessage({ id, lines, dark: !!opts.dark }, location.origin);
    });
  }

  /** NF-21: hängende Engine verwerfen und beim nächsten Auftrag neu starten. */
  restart(): void {
    this.restarts++;
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error('Render-Engine neu gestartet'));
    }
    this.pending.clear();
    this.frame?.remove();
    this.frame = null;
    this.ready = null;
  }

  dispose(): void {
    window.removeEventListener('message', this.onMessage);
    this.restart();
  }
}

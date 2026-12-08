import { DocumentStore, executeCommand, type ChangeEvent, type Command, type TextEdit } from '@puml/core-edit';
import { parseAndBuild, type BuiltModel } from '@puml/core-model';
import type { SvgMapping } from '@puml/mapping';
import { IframeRenderer, RemoteRenderer, RenderService, type RenderError } from '@puml/renderer';
import { translate, type Lang } from './i18n';
import { Interactions } from './interactions.svelte';
import {
  TEMPLATES,
  clearDraft,
  loadDraft,
  normalizeText,
  saveDraft,
  saveToHandle,
  saveAsDialog,
  serializeText,
  type DocFormat,
  type OpenedFile,
} from './files';

export type ViewMode = 'graphic' | 'text' | 'split';
export type SplitDir = 'h' | 'v';
export type ThemeMode = 'system' | 'light' | 'dark';

export interface Settings {
  view: ViewMode;
  split: SplitDir;
  theme: ThemeMode;
  lang: Lang;
  paletteOpen: boolean;
  propsOpen: boolean;
  leftTab: 'palette' | 'outline';
  leftWidth: number;
  rightWidth: number;
  textRatio: number;
  remoteUse: boolean;
  remoteUrl: string;
  confirmDelete: boolean;
  allowRemoteIncludes: boolean;
  debounce: number;
  dev: boolean;
  minimap: boolean;
}

const DEFAULTS: Settings = {
  view: 'split',
  split: 'h',
  theme: 'system',
  lang: navigator.language?.startsWith('en') ? 'en' : 'de',
  paletteOpen: true,
  propsOpen: true,
  leftTab: 'palette',
  leftWidth: 240,
  rightWidth: 280,
  textRatio: 0.4,
  remoteUse: false,
  remoteUrl: '',
  confirmDelete: true,
  allowRemoteIncludes: false,
  debounce: 150,
  dev: false,
  minimap: false,
};

function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem('puml.settings') ?? '{}') as Partial<Settings>) };
  } catch {
    return { ...DEFAULTS };
  }
}

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error';
}

export interface Problem {
  line: number; // 1-basiert
  message: string;
  source: 'parser' | 'engine';
}

const LOCAL_INCLUDE = /^\s*!include(?:_many|_once|sub)?\s+(?!https?:|<)\S/i;
const REMOTE_INCLUDE = /^\s*!include(?:url|_many|_once|sub)?\s+(?:https?:)/i;

declare const __ENGINE_VERSION__: string;
export const ENGINE_VERSION = typeof __ENGINE_VERSION__ === 'string' ? __ENGINE_VERSION__ : '?';
declare const __APP_VERSION__: string;
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '?';

/** Zentraler Anwendungszustand. Einzige schreibbare Quelle des Textes ist der DocumentStore. */
export class AppState {
  store = new DocumentStore('', 500);
  ix = new Interactions(this);
  settings = $state<Settings>(loadSettings());

  text = $state('');
  built = $state.raw<BuiltModel>(parseAndBuild(''));
  diagramIndex = $state(0);
  /** Anzahl der Änderungen, damit Komponenten auf jede Textänderung reagieren können. */
  rev = $state(0);
  /** Letzte Änderung (Editor-Synchronisation). */
  lastChange = $state.raw<ChangeEvent | null>(null);

  svg = $state('');
  /** SVG, das zum aktuellen Modell passt (nicht veraltet). */
  svgRev = $state(-1);
  mapping = $state.raw<SvgMapping | null>(null);
  renderError = $state.raw<(RenderError & { docLine: number }) | null>(null);
  rendering = $state(false);
  engineLoading = $state(true);
  engineFailure = $state('');
  renderMs = $state(0);
  blockedIncludes = $state(0);
  unresolvedIncludes = $state(0);

  selection = $state<string[]>([]);
  hover = $state<string | null>(null);
  zoom = $state(1);
  fitRequest = $state(0);
  cursorLine = $state(1);
  cursorCol = $state(1);
  /** Zeile, die im Texteditor angezeigt werden soll (1-basiert). */
  revealLine = $state<{ line: number; n: number } | null>(null);
  /** Element, dessen Inline-Bearbeitung öffnet, sobald die Grafik aktuell ist (SQ-03). */
  pendingEdit = $state<string | null>(null);

  toasts = $state<Toast[]>([]);
  dialog = $state<{ name: string; data?: unknown } | null>(null);
  inlineEdit = $state<{
    id: string;
    kind: string;
    value: string;
    rect: { x: number; y: number; w: number; h: number };
    multiline: boolean;
  } | null>(null);
  menu = $state<{ x: number; y: number; items: import('@puml/ui').MenuItem[] } | null>(null);

  fileName = $state('Unbenannt.puml');
  handle: FileSystemFileHandle | null = null;
  format: DocFormat = { bom: false, eol: 'lf', mixedEol: false };
  lastModified = 0;
  dirty = $state(false);
  canUndo = $state(false);
  canRedo = $state(false);

  private renderer: RenderService;
  private iframe: IframeRenderer;
  private renderTimer: ReturnType<typeof setTimeout> | undefined;
  private draftTimer: ReturnType<typeof setInterval> | undefined;
  private toastId = 0;
  private renderToken = 0;

  constructor() {
    this.iframe = new IframeRenderer(import.meta.env.BASE_URL + 'engine/');
    this.renderer = new RenderService(
      this.settings.remoteUse && this.settings.remoteUrl ? new RemoteRenderer(this.settings.remoteUrl) : this.iframe,
    );
    this.store.subscribe((e) => this.onChange(e));
    const initial = TEMPLATES.find((t) => t.id === 'seq-sample')!.text;
    this.store.load(initial);
    this.fileName = 'Unbenannt.puml';
    this.dirty = false;
    this.draftTimer = setInterval(() => void this.autosave(), 5000);
  }

  // ------------------------------------------------------------------ Abgeleitete Werte

  get type(): 'sequence' | 'class' | 'other' {
    return this.built.model.type;
  }
  get editable(): boolean {
    return (this.type === 'sequence' || this.type === 'class') && this.built.errors.length === 0;
  }
  /** Grafische Bearbeitung nur bei fehlerfreiem Text UND aktueller Grafik (SY-50/SY-51). */
  get interactive(): boolean {
    return this.editable && !this.stale;
  }
  get dark(): boolean {
    return (
      this.settings.theme === 'dark' ||
      (this.settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    );
  }
  get stale(): boolean {
    return this.svgRev !== this.rev;
  }
  get diagramCount(): number {
    return this.built.doc.diagrams.length;
  }
  get problems(): Problem[] {
    const out: Problem[] = this.built.errors.map((e) => ({
      line: e.line + 1,
      message: e.message,
      source: 'parser' as const,
    }));
    if (this.renderError)
      out.push({ line: this.renderError.docLine + 1, message: this.renderError.message, source: 'engine' });
    return out;
  }
  /** ID des Elements, in dem der Textcursor steht (kleinster umschließender Zeilenbereich, SY-31). */
  get cursorId(): string | null {
    const m = this.built.model;
    if (m.type === 'other') return null;
    const line = this.cursorLine - 1;
    let best: { id: string; span: number } | null = null;
    for (const e of m.flat) {
      if (e.kind === 'container' && e.id === 'c:root') continue;
      const last = e.kind === 'participant' ? (e.decl ? e.decl.lastLine : e.firstLine) : e.lastLine;
      const first = e.kind === 'participant' && e.decl ? e.decl.firstLine : e.firstLine;
      if (line >= first && line <= last) {
        const span = last - first;
        if (!best || span < best.span) best = { id: e.id, span };
      }
    }
    return best?.id ?? null;
  }
  get remoteActive(): boolean {
    return this.renderer.kind === 'remote';
  }
  t = (key: string, ...args: (string | number)[]) => translate(this.settings.lang, key, ...args);

  // ------------------------------------------------------------------ Einstellungen

  saveSettings(): void {
    try {
      localStorage.setItem('puml.settings', JSON.stringify(this.settings));
    } catch {
      /* Speicher voll/gesperrt: ignorieren */
    }
    document.documentElement.dataset.theme = this.dark ? 'dark' : 'light';
    document.documentElement.lang = this.settings.lang;
  }

  applyRenderBackend(): void {
    const useRemote = this.settings.remoteUse && /^https?:\/\//.test(this.settings.remoteUrl);
    if (useRemote) this.renderer.setBackend(new RemoteRenderer(this.settings.remoteUrl));
    else if (this.renderer.kind === 'remote') this.renderer.setBackend(this.iframe);
    this.scheduleRender(0);
  }

  // ------------------------------------------------------------------ Änderungen

  private onChange(e: ChangeEvent): void {
    this.text = e.text;
    this.lastChange = e;
    this.rev++;
    this.reparse();
    this.dirty = this.store.dirty;
    this.canUndo = this.store.canUndo;
    this.canRedo = this.store.canRedo;
    if (e.selection) this.selection = e.selection;
    else this.pruneSelection();
    this.scheduleRender();
  }

  private reparse(): void {
    const doc = parseAndBuild(this.text, 0).doc;
    const idx = Math.min(this.diagramIndex, Math.max(0, doc.diagrams.length - 1));
    this.diagramIndex = idx;
    this.built = parseAndBuild(this.text, idx);
  }

  private pruneSelection(): void {
    const m = this.built.model;
    if (m.type === 'other') {
      if (this.selection.length) this.selection = [];
      return;
    }
    const keep = this.selection.filter((id) => m.byId.has(id));
    if (keep.length !== this.selection.length) this.selection = keep;
  }

  /** Text im Editor getippt: als Benutzeränderung buchen. */
  typed(edits: TextEdit[]): void {
    this.store.transact(edits, { source: 'user', groupKey: 'typing' });
  }

  /** Führt einen Grafikbefehl aus. Gibt true zurück, wenn der Text geändert wurde. */
  run(cmd: Command | Command[], label?: string): { ok: boolean; focusOffset?: number } {
    const list = Array.isArray(cmd) ? cmd : [cmd];
    const sel = [...this.selection];
    let text = this.store.getText();
    const all: TextEdit[] = [];
    let focus: number | undefined;
    // mehrere Befehle werden nacheinander angewendet und als ein Undo-Schritt gebucht
    for (const c of list) {
      const r = executeCommand(text, this.diagramIndex, c);
      if (!r.ok) {
        this.toast(r.error ?? 'Fehler', 'error');
        return { ok: false };
      }
      all.push(...r.edits);
      text = r.text;
      if (r.focusOffset !== undefined) focus = r.focusOffset;
    }
    if (text === this.store.getText()) {
      return { ok: true };
    }
    const edit = list.length === 1 ? all : diffAsEdit(this.store.getText(), text);
    this.store.transact(edit, { source: 'graphic', label, selectionBefore: sel });
    return { ok: true, focusOffset: focus };
  }

  undo(): void {
    this.store.undo();
  }
  redo(): void {
    this.store.redo();
  }

  /** Wählt das Element, das in der angegebenen Zeile (0-basiert) beginnt (neu angelegte Elemente). */
  selectAtLine(line0: number): void {
    const m = this.built.model;
    if (m.type === 'other') return;
    const hit = m.flat.find((e) => e.firstLine === line0 && e.kind !== 'container');
    const cont = hit ?? m.flat.find((e) => e.firstLine === line0);
    if (cont) this.selection = [cont.id];
  }

  select(ids: string[], additive = false): void {
    this.selection = additive ? [...new Set([...this.selection, ...ids])] : ids;
  }

  // ------------------------------------------------------------------ Rendering

  scheduleRender(delay = this.settings.debounce): void {
    clearTimeout(this.renderTimer);
    this.renderTimer = setTimeout(() => void this.renderNow(), delay);
  }

  async renderNow(): Promise<void> {
    const rev = this.rev;
    const token = ++this.renderToken;
    const d = this.built.diagram;
    if (!d) {
      this.svg = '';
      this.svgRev = rev;
      this.mapping = null;
      this.renderError = null;
      this.rendering = false;
      return;
    }
    const lines = this.built.doc.lines
      .slice(d.startLine, d.endLine >= 0 ? d.endLine + 1 : undefined)
      .map((l) => l.text);
    // NF-13: entfernte Includes sind standardmäßig gesperrt (nur Kommentar an die Engine geben)
    this.blockedIncludes = 0;
    this.unresolvedIncludes = 0;
    if (!this.settings.allowRemoteIncludes) {
      for (let i = 0; i < lines.length; i++) {
        if (REMOTE_INCLUDE.test(lines[i])) {
          lines[i] = "' blockiert: " + lines[i].trim().replace(/^!/, '');
          this.blockedIncludes++;
        }
      }
    }
    // SY-72: lokale Includes kann der Browser ohne Ordnerzugriff nicht auflösen (SY-71 offen); sie bleiben im Text
    // unverändert, werden aber beim Rendern übersprungen, damit der Rest des Diagramms darstellbar bleibt.
    for (let i = 0; i < lines.length; i++) {
      if (LOCAL_INCLUDE.test(lines[i])) {
        lines[i] = "' übersprungen: " + lines[i].trim().replace(/^!/, '');
        this.unresolvedIncludes++;
      }
    }
    if (d.endLine < 0) lines.push('@enduml');
    this.rendering = true;
    try {
      if (this.renderer.kind === 'local') {
        await this.iframe.start();
        this.engineLoading = false;
      }
      const r = await this.renderer.render(lines, { dark: this.dark });
      if (!r || token !== this.renderToken) return;
      this.renderMs = r.ms;
      if (r.error) {
        this.renderError = { ...r.error, docLine: d.startLine + (r.error.line ?? 0) };
        // veraltete, aber gültige Grafik bleibt stehen (RN-03); nur wenn noch keine existiert, Fehler-SVG zeigen
        if (!this.svg) {
          this.svg = r.svg;
          this.svgRev = -1;
        }
      } else {
        this.renderError = null;
        this.svg = r.svg;
        this.svgRev = rev;
      }
      this.engineFailure = '';
    } catch (e) {
      this.engineLoading = false;
      this.engineFailure = (e as Error).message;
    } finally {
      if (token === this.renderToken) this.rendering = false;
    }
  }

  /** Quelltext für Export/Teilen: das gewählte Diagramm (oder die ganze Datei mit `whole`). */
  exportSource(whole = false): string {
    const d = this.built.diagram;
    if (whole || !d || this.diagramCount <= 1) return this.store.getText();
    const end = d.endLine >= 0 ? d.endLine : this.built.doc.lines.length - 1;
    return (
      this.built.doc.lines
        .slice(d.startLine, end + 1)
        .map((l) => l.text)
        .join('\n') + '\n'
    );
  }

  // ------------------------------------------------------------------ Benachrichtigungen

  toast(text: string, kind: 'info' | 'error' = 'info'): void {
    const id = ++this.toastId;
    this.toasts = [...this.toasts, { id, text, kind }];
    setTimeout(() => (this.toasts = this.toasts.filter((x) => x.id !== id)), kind === 'error' ? 8000 : 3500);
  }

  reveal(line1: number): void {
    this.revealLine = { line: line1, n: (this.revealLine?.n ?? 0) + 1 };
  }

  // ------------------------------------------------------------------ Dateien

  loadRaw(f: Pick<OpenedFile, 'name' | 'raw' | 'handle' | 'lastModified'>): void {
    const n = normalizeText(f.raw);
    this.format = n.format;
    this.handle = f.handle;
    this.lastModified = f.lastModified;
    this.fileName = f.name;
    this.selection = [];
    this.diagramIndex = 0;
    this.store.load(n.text);
    this.dirty = false;
    void clearDraft();
  }

  newFrom(id: string): void {
    const t = TEMPLATES.find((x) => x.id === id) ?? TEMPLATES[0];
    this.loadRaw({ name: 'Unbenannt.puml', raw: t.text, handle: null, lastModified: 0 });
  }

  async save(as = false): Promise<void> {
    const content = serializeText(this.store.getText(), this.format);
    try {
      if (!as && this.handle) {
        this.lastModified = await saveToHandle(this.handle, content);
      } else {
        const r = await saveAsDialog(
          this.fileName.endsWith('.puml') ? this.fileName : this.fileName + '.puml',
          content,
        );
        if (!r) return;
        this.handle = r.handle;
        this.fileName = r.name;
        this.lastModified = r.lastModified;
      }
      this.store.markClean();
      this.dirty = false;
      void clearDraft();
      this.toast(this.t('toast.saved'));
    } catch (e) {
      this.toast((e as Error).message, 'error');
    }
  }

  private async autosave(): Promise<void> {
    if (!this.store.dirty) return;
    await saveDraft({
      id: 'current',
      name: this.fileName,
      text: this.store.getText(),
      format: this.format,
      time: Date.now(),
    });
  }

  /** SY-73: externe Änderung der geöffneten Datei erkennen. */
  async checkExternal(): Promise<void> {
    if (!this.handle || this.dialog) return;
    try {
      const f = await this.handle.getFile();
      if (f.lastModified !== this.lastModified) {
        this.dialog = { name: 'external', data: { name: f.name, lastModified: f.lastModified } };
      }
    } catch {
      /* Datei nicht mehr lesbar: ignorieren */
    }
  }
  async reloadFromDisk(): Promise<void> {
    if (!this.handle) return;
    const f = await this.handle.getFile();
    this.loadRaw({ name: f.name, raw: await f.text(), handle: this.handle, lastModified: f.lastModified });
  }
  keepExternal(lastModified: number): void {
    this.lastModified = lastModified;
  }

  /** NF-22: unerwartete Fehler lokal protokollieren und verständlich melden. */
  logError(where: string, err: unknown): void {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[PlantUML-Editor]', where, err);
    try {
      const log = JSON.parse(localStorage.getItem('puml.errorlog') ?? '[]') as unknown[];
      log.push({ t: new Date().toISOString(), where, msg, rev: this.rev, type: this.type });
      localStorage.setItem('puml.errorlog', JSON.stringify(log.slice(-50)));
    } catch {
      /* ignorieren */
    }
    this.toast(this.t('banner.internal') + ': ' + msg, 'error');
  }

  async checkDraft(): Promise<void> {
    const d = await loadDraft();
    if (d && d.text !== this.store.getText()) this.dialog = { name: 'recover', data: d };
  }

  dispose(): void {
    clearInterval(this.draftTimer);
    clearTimeout(this.renderTimer);
    this.iframe.dispose();
  }
}

/** Minimaler zusammenhängender Edit zwischen zwei Texten (gemeinsames Präfix/Suffix abziehen). */
export function diffAsEdit(a: string, b: string): TextEdit[] {
  if (a === b) return [];
  let s = 0;
  const max = Math.min(a.length, b.length);
  while (s < max && a.charCodeAt(s) === b.charCodeAt(s)) s++;
  let ea = a.length;
  let eb = b.length;
  while (ea > s && eb > s && a.charCodeAt(ea - 1) === b.charCodeAt(eb - 1)) {
    ea--;
    eb--;
  }
  return [{ from: s, to: ea, insert: b.slice(s, eb) }];
}

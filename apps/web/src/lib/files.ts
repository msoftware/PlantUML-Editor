import { decodePlantUml, encodePlantUml, extractEncodedFromUrl } from '@puml/renderer';
import { inflate } from 'pako';

// ------------------------------------------------------------------ Vorlagen (FI-01)

export interface Template {
  id: string;
  label: string;
  text: string;
}

export const TEMPLATES: Template[] = [
  // PlantUML lehnt ein Diagramm ohne jede Anweisung ab („Empty description“); ein Teilnehmer genügt als Gerüst
  { id: 'seq-empty', label: 'dlg.template.seqEmpty', text: '@startuml\nparticipant Teilnehmer1\n@enduml\n' },
  {
    id: 'seq-sample',
    label: 'dlg.template.seqSample',
    text: '@startuml\ntitle Bestellung\nactor Kunde\nparticipant Shop\ndatabase DB\n\nKunde -> Shop : Bestellung aufgeben\nactivate Shop\nShop -> DB : Bestand prüfen\nDB --> Shop : verfügbar\nalt verfügbar\n  Shop --> Kunde : Bestätigung\nelse nicht verfügbar\n  Shop --> Kunde : Absage\nend\ndeactivate Shop\n@enduml\n',
  },
  { id: 'cls-empty', label: 'dlg.template.clsEmpty', text: '@startuml\nclass Klasse1\n@enduml\n' },
  {
    id: 'cls-sample',
    label: 'dlg.template.clsSample',
    text: '@startuml\ntitle Domänenmodell\npackage shop {\n  class Kunde {\n    +name : String\n    +email : String\n  }\n  class Bestellung {\n    +datum : Date\n    +summe() : Decimal\n  }\n  interface Zahlung {\n    +zahle(betrag : Decimal)\n  }\n}\nKunde "1" --> "*" Bestellung : gibt auf\nBestellung ..> Zahlung\n@enduml\n',
  },
];

// ------------------------------------------------------------------ BOM/Zeilenende (FI-04)

export type EolMode = 'lf' | 'crlf' | 'cr';
export interface DocFormat {
  bom: boolean;
  eol: EolMode;
  /** Datei enthielt gemischte Zeilenenden (wird beim Speichern auf das vorherrschende vereinheitlicht). */
  mixedEol: boolean;
}

/** Zerlegt Rohtext in LF-normalisierten Text plus Format; `serialize` kehrt das um. */
export function normalizeText(raw: string): { text: string; format: DocFormat } {
  const bom = raw.charCodeAt(0) === 0xfeff;
  const body = bom ? raw.slice(1) : raw;
  const crlf = (body.match(/\r\n/g) ?? []).length;
  const lf = (body.match(/(?<!\r)\n/g) ?? []).length;
  const cr = (body.match(/\r(?!\n)/g) ?? []).length;
  const kinds = [crlf, lf, cr].filter((n) => n > 0).length;
  const eol: EolMode = crlf >= lf && crlf >= cr && crlf > 0 ? 'crlf' : cr > lf && cr > 0 ? 'cr' : 'lf';
  return { text: body.replace(/\r\n|\r/g, '\n'), format: { bom, eol, mixedEol: kinds > 1 } };
}

export function serializeText(text: string, f: DocFormat): string {
  const nl = f.eol === 'crlf' ? '\r\n' : f.eol === 'cr' ? '\r' : '\n';
  return (f.bom ? '﻿' : '') + (nl === '\n' ? text : text.replace(/\n/g, nl));
}

// ------------------------------------------------------------------ Dateien

export const OPEN_EXTENSIONS = ['.puml', '.plantuml', '.pu', '.iuml', '.wsd', '.txt'];

interface FsWindow {
  showOpenFilePicker?: (o: unknown) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (o: unknown) => Promise<FileSystemFileHandle>;
  showDirectoryPicker?: (o?: unknown) => Promise<FileSystemDirectoryHandle>;
}
const w = () => window as unknown as FsWindow;
export const hasFsAccess = () => typeof w().showOpenFilePicker === 'function';
export const hasDirPicker = () => typeof w().showDirectoryPicker === 'function';

const pickerTypes = [{ description: 'PlantUML', accept: { 'text/plain': OPEN_EXTENSIONS } }];

export interface OpenedFile {
  name: string;
  raw: string;
  handle: FileSystemFileHandle | null;
  lastModified: number;
}

export async function openFileDialog(): Promise<OpenedFile | null> {
  if (hasFsAccess()) {
    try {
      const [h] = await w().showOpenFilePicker!({ types: pickerTypes, multiple: false });
      const f = await h.getFile();
      return { name: f.name, raw: await f.text(), handle: h, lastModified: f.lastModified };
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return null;
      throw e;
    }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = OPEN_EXTENSIONS.join(',');
    input.onchange = async () => {
      const f = input.files?.[0];
      resolve(f ? { name: f.name, raw: await f.text(), handle: null, lastModified: f.lastModified } : null);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export async function readDroppedFile(file: File, handle: FileSystemFileHandle | null = null): Promise<OpenedFile> {
  return { name: file.name, raw: await file.text(), handle, lastModified: file.lastModified };
}

/** Speichert in dieselbe Datei (File System Access API) – sonst „Speichern unter“ als Download (FI-03). */
export async function saveToHandle(handle: FileSystemFileHandle, content: string): Promise<number> {
  const ws = await handle.createWritable();
  await ws.write(content);
  await ws.close();
  return (await handle.getFile()).lastModified;
}

export async function saveAsDialog(
  suggested: string,
  content: string,
): Promise<{ handle: FileSystemFileHandle | null; name: string; lastModified: number } | null> {
  if (w().showSaveFilePicker) {
    try {
      const h = await w().showSaveFilePicker!({ suggestedName: suggested, types: pickerTypes });
      const lm = await saveToHandle(h, content);
      return { handle: h, name: h.name, lastModified: lm };
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return null;
      throw e;
    }
  }
  download(suggested, new Blob([content], { type: 'text/plain;charset=utf-8' }));
  return { handle: null, name: suggested, lastModified: Date.now() };
}

export function download(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ------------------------------------------------------------------ Entwürfe (IndexedDB, FI-05)

export interface Draft {
  id: 'current';
  name: string;
  text: string;
  format: DocFormat;
  time: number;
}

const DB = 'plantuml-editor';
function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('drafts', { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function saveDraft(d: Draft): Promise<void> {
  const db = await idb();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction('drafts', 'readwrite');
    tx.objectStore('drafts').put(d);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}
export async function loadDraft(): Promise<Draft | null> {
  try {
    const db = await idb();
    const d = await new Promise<Draft | null>((res, rej) => {
      const rq = db.transaction('drafts').objectStore('drafts').get('current');
      rq.onsuccess = () => res((rq.result as Draft) ?? null);
      rq.onerror = () => rej(rq.error);
    });
    db.close();
    return d;
  } catch {
    return null;
  }
}
export async function clearDraft(): Promise<void> {
  try {
    const db = await idb();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('drafts', 'readwrite');
      tx.objectStore('drafts').delete('current');
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  } catch {
    /* ignorieren */
  }
}

// ------------------------------------------------------------------ Export (EX-01 … EX-06)

/** SVG exportieren; optional mit eingebettetem Quelltext wie bei PlantUML üblich (`<?plantuml-src …?>`). */
export function buildExportSvg(svg: string, source: string, embedSource: boolean): string {
  let out = svg.replace(
    /\sdata-(?:source-line|entity-\d|entity-uid|qualified-name|link-type|visibility-modifier)="[^"]*"/g,
    '',
  );
  if (embedSource) out = out.replace(/<\/svg>\s*$/, `<?plantuml-src ${encodePlantUml(source)}?></svg>`);
  return out;
}

function svgSize(svg: string): { w: number; h: number } {
  const m = /viewBox="[\d.\-]+ [\d.\-]+ ([\d.]+) ([\d.]+)"/.exec(svg);
  return m ? { w: Math.ceil(Number(m[1])), h: Math.ceil(Number(m[2])) } : { w: 800, h: 600 };
}

export async function svgToPng(svg: string, scale: number, background: 'white' | 'transparent'): Promise<Blob> {
  const { w: wd, h: ht } = svgSize(svg);
  const url = URL.createObjectURL(
    new Blob([svg.replace(/<svg /, `<svg width="${wd}" height="${ht}" `)], { type: 'image/svg+xml' }),
  );
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('SVG konnte nicht als Bild geladen werden'));
      img.src = url;
    });
    const c = document.createElement('canvas');
    c.width = wd * scale;
    c.height = ht * scale;
    const ctx = c.getContext('2d')!;
    if (background === 'white') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) =>
      c.toBlob((b) => (b ? res(b) : rej(new Error('PNG-Erzeugung fehlgeschlagen'))), 'image/png'),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
export async function copyImage(blob: Blob): Promise<boolean> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
    return true;
  } catch {
    return false;
  }
}

export const markdownBlock = (source: string) => '```plantuml\n' + source.replace(/\n$/, '') + '\n```\n';

// ------------------------------------------------------------------ Teilen (FI-09)

export function shareUrl(source: string): string {
  const u = new URL(location.href);
  u.hash = 'puml=' + encodePlantUml(source);
  return u.toString();
}
export function sourceFromHash(hash: string): string | null {
  const m = /^#?puml=([0-9A-Za-z_-]+)$/.exec(hash);
  if (!m) return null;
  try {
    return decodePlantUml(m[1]);
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ Import (IM-01 … IM-03)

/** Erkennt Klartext, kodierte PlantUML-URLs, SVG/PNG-Dateien mit Quelltext. */
export function textFromClipboardString(input: string): string | null {
  const t = input.trim();
  if (/^@start\w+/m.test(t)) return t.endsWith('\n') ? t : t + '\n';
  const enc = extractEncodedFromUrl(t) ?? (/^[0-9A-Za-z_-]{20,}$/.test(t) ? t : null);
  if (enc) {
    try {
      return decodePlantUml(enc);
    } catch {
      return null;
    }
  }
  return null;
}

export function sourceFromSvg(svg: string): string | null {
  const m = /<\?plantuml-src ([0-9A-Za-z_-]+)\?>/.exec(svg);
  if (!m) return null;
  try {
    return decodePlantUml(m[1]);
  } catch {
    return null;
  }
}

/** Liest PlantUML-Quelltext aus PNG-Textchunks (tEXt/zTXt/iTXt, Schlüssel „plantuml“). */
export function sourceFromPng(bytes: Uint8Array): string | null {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 8 || sig.some((b, i) => bytes[i] !== b)) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 8;
  const dec = new TextDecoder();
  while (p + 8 <= bytes.length) {
    const len = dv.getUint32(p);
    const type = dec.decode(bytes.subarray(p + 4, p + 8));
    const data = bytes.subarray(p + 8, p + 8 + len);
    if (type === 'tEXt' || type === 'zTXt' || type === 'iTXt') {
      const z = data.indexOf(0);
      const key = dec.decode(data.subarray(0, z));
      if (key.toLowerCase() === 'plantuml') {
        let val: string;
        if (type === 'tEXt') val = dec.decode(data.subarray(z + 1));
        else if (type === 'zTXt') val = dec.decode(inflate(data.subarray(z + 2)));
        else {
          const compressed = data[z + 1] === 1;
          let q = z + 3;
          q = data.indexOf(0, q) + 1; // Sprache
          q = data.indexOf(0, q) + 1; // übersetzter Schlüssel
          const body = data.subarray(q);
          val = dec.decode(compressed ? inflate(body) : body);
        }
        const t =
          textFromClipboardString(val) ?? (/^[0-9A-Za-z_-]{8,}$/.test(val.trim()) ? safeDecode(val.trim()) : null);
        if (t) return t;
      }
    }
    p += 12 + len;
    if (type === 'IEND') break;
  }
  return null;
}
const safeDecode = (s: string) => {
  try {
    return decodePlantUml(s);
  } catch {
    return null;
  }
};

/** PlantUML-Blöcke aus Markdown (```plantuml) mit Zeilenbereichen (IM-03). */
export function extractMarkdownBlocks(md: string): { start: number; end: number; source: string }[] {
  const out: { start: number; end: number; source: string }[] = [];
  const re = /^```(?:plantuml|puml)\s*\n([\s\S]*?)^```/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md))) {
    const start = m.index + m[0].indexOf('\n') + 1;
    out.push({ start, end: start + m[1].length, source: m[1] });
  }
  return out;
}

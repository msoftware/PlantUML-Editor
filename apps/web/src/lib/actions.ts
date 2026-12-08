import { copyText as buildCopyText, executeCommand, type Command } from '@puml/core-edit';
import type { ClassModel, ClsContainer, SeqContainer, SeqItem, SequenceModel } from '@puml/core-model';
import { MODULES } from '@puml/ui';
import type { AppState } from './state.svelte';
import {
  buildExportSvg,
  copyImage,
  copyText,
  download,
  extractMarkdownBlocks,
  markdownBlock,
  shareUrl,
  sourceFromPng,
  sourceFromSvg,
  svgToPng,
  textFromClipboardString,
} from './files';

const baseName = (app: AppState) => app.fileName.replace(/\.[^.]+$/, '') || 'diagramm';

// ------------------------------------------------------------------ Löschen / Kopieren / Einfügen

export function deleteSelection(app: AppState, force = false): void {
  const ids = [...app.selection];
  if (!ids.length || !app.editable) return;
  const m = app.built.model;
  if (m.type === 'other') return;
  const cmd: Command =
    m.type === 'sequence'
      ? { domain: 'sequence', cmd: { type: 'Delete', ids } }
      : { domain: 'class', cmd: { type: 'Delete', ids } };
  const dry = executeCommand(app.store.getText(), app.diagramIndex, cmd);
  if (!dry.ok) {
    app.toast(dry.error ?? 'Fehler', 'error');
    return;
  }
  const n = dry.affectedLines ?? 0;
  if (!force && n > 3 && app.settings.confirmDelete) {
    app.dialog = { name: 'confirmDelete', data: { cmd, lines: n } };
    return;
  }
  app.run(cmd, 'Löschen');
  app.selection = [];
}

export async function copySelection(app: AppState, cut = false): Promise<void> {
  if (!app.selection.length || app.type === 'other') return;
  const lines = buildCopyText(app.built, app.selection);
  if (!lines.length) return;
  const ok = await copyText(lines.join('\n') + '\n');
  app.toast(ok ? app.t('toast.copied') : app.t('toast.copyFail'), ok ? 'info' : 'error');
  if (ok && cut) deleteSelection(app, true);
}

/** Fügt Text (aus der Zwischenablage) im Diagramm ein: nach der Auswahl, sonst am Ende. */
export function pasteText(app: AppState, text: string): void {
  const m = app.built.model;
  if (m.type === 'other' || !app.editable) return;
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
  if (m.type === 'sequence') {
    const sm = m as SequenceModel;
    const sel = app.selection
      .map((id) => sm.byId.get(id))
      .find((e): e is SeqItem => !!e && e.kind !== 'participant' && 'parent' in e);
    let pos: { container: import('@puml/core-edit').ContainerRef; index: number } = {
      container: { type: 'root' },
      index: sm.root.items.length,
    };
    if (sel) {
      const c: SeqContainer = sel.parent;
      const idx = c.items.indexOf(sel) + 1;
      if (c.kind === 'root') pos = { container: { type: 'root' }, index: idx };
      else if (c.kind === 'box') pos = { container: { type: 'box', id: c.id }, index: idx };
      else {
        for (const e of sm.flat)
          if (e.kind === 'fragment') {
            const bi = e.branches.indexOf(c);
            if (bi >= 0) pos = { container: { type: 'branch', fragId: e.id, branch: bi }, index: idx };
          }
      }
    }
    app.run({ domain: 'sequence', cmd: { type: 'Paste', lines, pos } }, 'Einfügen');
  } else {
    const cm = m as ClassModel;
    const sel = app.selection.map((id) => cm.byId.get(id)).find((e) => e && e.kind === 'container') as
      ClsContainer | undefined;
    app.run({ domain: 'class', cmd: { type: 'Paste', lines, container: sel?.id } }, 'Einfügen');
  }
}

export function duplicateSelection(app: AppState): void {
  if (!app.selection.length || app.type === 'other') return;
  const lines = buildCopyText(app.built, app.selection);
  if (lines.length) pasteText(app, lines.join('\n'));
}

export async function pasteFromClipboard(app: AppState): Promise<void> {
  try {
    const t = await navigator.clipboard.readText();
    if (t) pasteText(app, t);
  } catch {
    app.toast(app.t('toast.copyFail'), 'error');
  }
}

// ------------------------------------------------------------------ Inline-Bearbeitung

export function startInlineEdit(app: AppState, id: string): void {
  const m = app.built.model;
  if (m.type === 'other' || !app.editable) return;
  const mod = MODULES[m.type];
  const f = mod.propertyFields(app.built, [id]).find((x) => x.type === 'text' || x.type === 'textarea');
  const rect = app.mapping?.items.get(id)?.rect;
  if (!f || !rect) {
    app.toast(app.t('toast.readonly'));
    return;
  }
  app.inlineEdit = { id, kind: f.key, value: String(f.value), rect, multiline: f.type === 'textarea' };
}

export function commitInlineEdit(app: AppState, value: string): void {
  const ie = app.inlineEdit;
  app.inlineEdit = null;
  if (!ie) return;
  const m = app.built.model;
  if (m.type === 'other') return;
  const mod = MODULES[m.type];
  const f = mod.propertyFields(app.built, [ie.id]).find((x) => x.key === ie.kind);
  if (f && value !== ie.value) app.run(f.apply(value), 'Beschriften');
}

export function startMemberEdit(app: AppState, classId: string, line: number | null): void {
  const m = app.built.model;
  if (m.type !== 'class') return;
  const cls = m.byId.get(classId);
  if (!cls || cls.kind !== 'classifier') return;
  const rect =
    line === null
      ? app.mapping?.items.get(classId)?.rect
      : app.mapping?.members.find((b) => b.classId === classId && b.line === line)?.rect;
  if (!rect) return;
  const text = line === null ? '' : (cls.members.find((x) => x.line === line)?.text ?? '');
  app.inlineEdit = {
    id: classId,
    kind: line === null ? 'member:new' : `member:${line}`,
    value: text,
    rect,
    multiline: false,
  };
}

export function commitMemberEdit(app: AppState, value: string): void {
  const ie = app.inlineEdit;
  app.inlineEdit = null;
  if (!ie) return;
  const [, what] = ie.kind.split(':');
  if (what === 'new') {
    if (value.trim())
      app.run(
        { domain: 'class', cmd: { type: 'AddMember', classId: ie.id, text: value.trim() } },
        'Mitglied hinzufügen',
      );
  } else if (value.trim() === '')
    app.run({ domain: 'class', cmd: { type: 'DeleteMember', classId: ie.id, line: Number(what) } }, 'Mitglied löschen');
  else if (value !== ie.value)
    app.run(
      { domain: 'class', cmd: { type: 'EditMember', classId: ie.id, line: Number(what), text: value } },
      'Mitglied bearbeiten',
    );
}

// ------------------------------------------------------------------ Export / Import

export function exportSvg(app: AppState, embed: boolean): void {
  if (!app.svg || app.stale) {
    app.toast(app.t('banner.stale'), 'error');
    return;
  }
  const svg = buildExportSvg(app.svg, app.exportSource(), embed);
  download(baseName(app) + '.svg', new Blob([svg], { type: 'image/svg+xml' }));
}

export async function exportPng(app: AppState, scale: number, bg: 'white' | 'transparent'): Promise<void> {
  try {
    const blob = await svgToPng(buildExportSvg(app.svg, app.exportSource(), false), scale, bg);
    download(baseName(app) + '.png', blob);
  } catch (e) {
    app.toast((e as Error).message, 'error');
  }
}

export function exportPuml(app: AppState): void {
  download(baseName(app) + '.puml', new Blob([app.exportSource(true)], { type: 'text/plain;charset=utf-8' }));
}

export async function copyAsSvg(app: AppState): Promise<void> {
  const ok = await copyText(buildExportSvg(app.svg, app.exportSource(), false));
  app.toast(ok ? app.t('toast.copied') : app.t('toast.copyFail'), ok ? 'info' : 'error');
}
export async function copyAsPng(app: AppState): Promise<void> {
  try {
    const ok = await copyImage(await svgToPng(buildExportSvg(app.svg, app.exportSource(), false), 2, 'white'));
    app.toast(ok ? app.t('toast.copied') : app.t('toast.copyFail'), ok ? 'info' : 'error');
  } catch (e) {
    app.toast((e as Error).message, 'error');
  }
}
export async function copyAsMarkdown(app: AppState): Promise<void> {
  const ok = await copyText(markdownBlock(app.exportSource()));
  app.toast(ok ? app.t('toast.copied') : app.t('toast.copyFail'), ok ? 'info' : 'error');
}
export async function copyShareLink(app: AppState): Promise<void> {
  const ok = await copyText(shareUrl(app.exportSource(true)));
  app.toast(ok ? app.t('toast.shareCopied') : app.t('toast.copyFail'), ok ? 'info' : 'error');
}

/** Importiert aus Text, SVG-/PNG-Dateien oder Markdown (IM-01 … IM-03). Gibt false zurück, wenn nichts erkannt wurde. */
export async function importFile(app: AppState, file: File): Promise<boolean> {
  const name = file.name.toLowerCase();
  let source: string | null = null;
  if (name.endsWith('.png')) source = sourceFromPng(new Uint8Array(await file.arrayBuffer()));
  else {
    const raw = await file.text();
    if (name.endsWith('.svg')) source = sourceFromSvg(raw);
    else if (name.endsWith('.md') || name.endsWith('.markdown')) {
      const blocks = extractMarkdownBlocks(raw);
      if (blocks.length) {
        app.loadRaw({
          name: file.name.replace(/\.\w+$/, '.puml'),
          raw: blocks[0].source,
          handle: null,
          lastModified: 0,
        });
        if (blocks.length > 1) app.toast(`${blocks.length} Blöcke gefunden, erster geöffnet.`);
        return true;
      }
    } else {
      app.loadRaw({ name: file.name, raw, handle: null, lastModified: file.lastModified });
      return true;
    }
  }
  if (!source) return false;
  app.loadRaw({ name: file.name.replace(/\.\w+$/, '.puml'), raw: source, handle: null, lastModified: 0 });
  return true;
}

export function importFromString(app: AppState, input: string): boolean {
  const t = textFromClipboardString(input);
  if (!t) return false;
  app.loadRaw({ name: 'Import.puml', raw: t, handle: null, lastModified: 0 });
  return true;
}

// ------------------------------------------------------------------ Tastaturbedienung der Zeichenfläche (CV-12)

/** Tab / Umschalt+Tab: nächstes bzw. vorheriges Element in Quelltextreihenfolge auswählen. */
export function cycleSelection(app: AppState, dir: 1 | -1): void {
  const m = app.built.model;
  if (m.type === 'other' || !app.mapping) return;
  const ids = m.flat.filter((e) => app.mapping!.items.has(e.id)).map((e) => e.id);
  if (!ids.length) return;
  const cur = app.selection.length ? ids.indexOf(app.selection[app.selection.length - 1]) : -1;
  const next = cur < 0 ? (dir === 1 ? 0 : ids.length - 1) : (cur + dir + ids.length) % ids.length;
  app.selection = [ids[next]];
}

/** Alt+Pfeil hoch/runter: ausgewählte Elemente einer Abfolge um eine Position verschieben. */
export function moveSelectionByKey(app: AppState, dir: 1 | -1): void {
  const m = app.built.model;
  if (m.type !== 'sequence' || !app.editable) return;
  const items = app.selection.map((id) => m.byId.get(id)).filter((e): e is SeqItem => !!e && e.kind !== 'participant');
  if (!items.length || items.length !== app.selection.length) return;
  const parent = items[0].parent;
  if (!items.every((i) => i.parent === parent)) return;
  const idx = items.map((i) => parent.items.indexOf(i)).sort((a, b) => a - b);
  const target = dir < 0 ? idx[0] - 1 : idx[idx.length - 1] + 2;
  if (target < 0 || target > parent.items.length) return;
  let container: import('@puml/core-edit').ContainerRef = { type: 'root' };
  if (parent.kind === 'box') container = { type: 'box', id: parent.id };
  else if (parent.kind === 'branch') {
    for (const e of m.flat) {
      if (e.kind === 'fragment') {
        const bi = e.branches.indexOf(parent);
        if (bi >= 0) container = { type: 'branch', fragId: e.id, branch: bi };
      }
    }
  }
  app.run(
    { domain: 'sequence', cmd: { type: 'MoveItems', ids: items.map((i) => i.id), pos: { container, index: target } } },
    'Verschieben',
  );
}

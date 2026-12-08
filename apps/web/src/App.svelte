<script lang="ts">
  import { onMount } from 'svelte';
  import { AppState, ENGINE_VERSION } from './lib/state.svelte';
  import * as act from './lib/actions';
  import { openFileDialog, sourceFromHash } from './lib/files';
  import Canvas from './components/Canvas.svelte';
  import Editor from './components/Editor.svelte';
  import Menubar from './components/Menubar.svelte';
  import Palette from './components/Palette.svelte';
  import Outline from './components/Outline.svelte';
  import Properties from './components/Properties.svelte';
  import Overlays from './components/Overlays.svelte';

  const app = new AppState();
  (window as unknown as { __app: AppState }).__app = app;

  $effect(() => {
    void app.settings.theme;
    void app.settings.lang;
    app.saveSettings();
  });
  // Einstellungen bei jeder Änderung sichern
  $effect(() => {
    JSON.stringify(app.settings);
    app.saveSettings();
  });
  // Render-Neustart bei Wechsel des Farbschemas (Engine kennt dark)
  let lastDark = app.dark;
  $effect(() => {
    const d = app.dark;
    if (d !== lastDark) {
      lastDark = d;
      app.scheduleRender(0);
    }
  });

  onMount(() => {
    app.saveSettings();
    const fromHash = sourceFromHash(location.hash);
    if (fromHash) {
      app.loadRaw({ name: 'Geteilt.puml', raw: fromHash, handle: null, lastModified: 0 });
      history.replaceState(null, '', location.pathname + location.search);
    } else void app.checkDraft();
    void app.renderNow();
    const before = (e: BeforeUnloadEvent) => {
      if (app.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', before);
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRejection);
    window.addEventListener('focus', onFocus);
    const onFs = () => (fullscreen = !!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('beforeunload', before);
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRejection);
      window.removeEventListener('focus', onFocus);
      app.dispose();
    };
  });

  function onErr(e: ErrorEvent) {
    app.logError('window.onerror', e.error ?? e.message);
  }
  function onRejection(e: PromiseRejectionEvent) {
    app.logError('unhandledrejection', e.reason);
  }
  const onFocus = () => void app.checkExternal();

  // Vollbild wie F11 (Fullscreen API); Zustand folgt dem Dokument, auch bei Esc
  let fullscreen = $state(!!document.fullscreenElement);
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (e) {
      app.toast(app.t('toast.fullscreenFail'), 'error');
      app.logError('fullscreen', e);
    }
  }

  const typingTarget = (t: EventTarget | null) =>
    !!(t as HTMLElement | null)?.closest?.('.cm-editor, input, textarea, select, [contenteditable]');

  function onKey(ev: KeyboardEvent) {
    const mod = ev.ctrlKey || ev.metaKey;
    const k = ev.key.toLowerCase();
    if (mod && k === 's') {
      ev.preventDefault();
      void app.save(ev.shiftKey);
      return;
    }
    if (mod && k === 'o') {
      ev.preventDefault();
      void (async () => {
        const f = await openFileDialog();
        if (f) app.loadRaw(f);
      })();
      return;
    }
    if (mod && (k === '0' || k === '=' || k === '+' || k === '-') && !typingTarget(ev.target)) {
      ev.preventDefault();
      if (k === '0') app.fitRequest++;
      else app.zoom = Math.min(8, Math.max(0.1, app.zoom * (k === '-' ? 1 / 1.2 : 1.2)));
      return;
    }
    if (typingTarget(ev.target)) return;
    if ((ev.key === '?' || (mod && ev.key === '/')) && !app.dialog) {
      ev.preventDefault();
      app.dialog = { name: 'shortcuts' };
      return;
    }
    if (mod && k === 'z') {
      ev.preventDefault();
      ev.shiftKey ? app.redo() : app.undo();
    } else if (mod && k === 'y') {
      ev.preventDefault();
      app.redo();
    } else if (mod && k === 'c') {
      ev.preventDefault();
      void act.copySelection(app);
    } else if (mod && k === 'x') {
      ev.preventDefault();
      void act.copySelection(app, true);
    } else if (mod && k === 'd') {
      ev.preventDefault();
      act.duplicateSelection(app);
    } else if (mod && k === 'a') {
      ev.preventDefault();
      const m = app.built.model;
      if (m.type !== 'other') app.selection = [...(app.mapping?.items.keys() ?? [])];
    } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
      if (app.selection.length) {
        ev.preventDefault();
        act.deleteSelection(app);
      }
    } else if (ev.key === 'F2' && app.selection.length === 1) {
      ev.preventDefault();
      act.startInlineEdit(app, app.selection[0]);
    } else if (ev.key === 'Escape') {
      if (!app.ix.cancel()) app.selection = [];
    }
  }

  // Einfügen aus der Zwischenablage (Text oder PlantUML-URL)
  function onPaste(ev: ClipboardEvent) {
    if (typingTarget(ev.target)) return;
    const text = ev.clipboardData?.getData('text/plain');
    if (!text) return;
    ev.preventDefault();
    if (/^@start/m.test(text) && !app.selection.length && app.store.getText().trim().length < 30)
      act.importFromString(app, text);
    else act.pasteText(app, text);
  }

  // Dateien auf das Fenster ziehen (FI-02, IM-02)
  let dropping = $state(false);
  function onDragOver(ev: DragEvent) {
    if (ev.dataTransfer?.types.includes('Files')) {
      ev.preventDefault();
      dropping = true;
    }
  }
  async function onDrop(ev: DragEvent) {
    dropping = false;
    const f = ev.dataTransfer?.files?.[0];
    if (!f) return;
    ev.preventDefault();
    if (app.dirty && !window.confirm(app.t('dlg.unsavedBody'))) return;
    const ok = await act.importFile(app, f);
    if (ok) app.toast(app.t('toast.loaded', f.name));
    else app.toast(app.t('dlg.importFail'), 'error');
  }

  // Größenänderung der Bereiche (auch per Tastatur: Pfeiltasten)
  function resizeKey(kind: 'left' | 'right' | 'split', e: KeyboardEvent) {
    const d =
      e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    if (kind === 'left') app.settings.leftWidth = Math.min(480, Math.max(150, app.settings.leftWidth + d * 16));
    else if (kind === 'right') app.settings.rightWidth = Math.min(520, Math.max(180, app.settings.rightWidth - d * 16));
    else app.settings.textRatio = Math.min(0.85, Math.max(0.15, app.settings.textRatio - d * 0.03));
  }
  type Drag = { kind: 'left' | 'right' | 'split'; start: number; value: number };
  let drag: Drag | null = null;
  function startDrag(kind: Drag['kind'], ev: PointerEvent) {
    const vertical = app.settings.split === 'v';
    drag = {
      kind,
      start: kind === 'split' && vertical ? ev.clientY : ev.clientX,
      value:
        kind === 'left' ? app.settings.leftWidth : kind === 'right' ? app.settings.rightWidth : app.settings.textRatio,
    };
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
  }
  function moveDrag(ev: PointerEvent) {
    if (!drag) return;
    if (drag.kind === 'left')
      app.settings.leftWidth = Math.min(480, Math.max(150, drag.value + ev.clientX - drag.start));
    else if (drag.kind === 'right')
      app.settings.rightWidth = Math.min(520, Math.max(180, drag.value - (ev.clientX - drag.start)));
    else {
      const r = document.getElementById('center')!.getBoundingClientRect();
      const v = app.settings.split === 'v';
      const pos = v ? (ev.clientY - r.top) / r.height : (ev.clientX - r.left) / r.width;
      // Textanteil: Text liegt rechts bzw. unten
      app.settings.textRatio = Math.min(0.85, Math.max(0.15, 1 - pos));
    }
  }
  const endDrag = () => (drag = null);

  const showGraphic = $derived(app.settings.view !== 'text');
  const showText = $derived(app.settings.view !== 'graphic');
  const firstProblem = $derived(app.problems[0]);
</script>

<svelte:window
  onkeydown={onKey}
  onpaste={onPaste}
  ondragover={onDragOver}
  ondragleave={() => (dropping = false)}
  ondrop={onDrop}
/>

<div class="app" class:dropping>
  <header class="top">
    <strong class="brand">{app.t('app.name')}</strong>
    <Menubar {app} />
    <span class="file" title={app.fileName}>{app.fileName}{app.dirty ? ' •' : ''}</span>
    <span class="grow"></span>
    {#if app.diagramCount > 1}
      <label class="diagsel">
        {app.t('diag.select')}
        <select
          value={app.diagramIndex}
          onchange={(e) => {
            app.diagramIndex = Number(e.currentTarget.value);
            app.selection = [];
            app.store.load(app.store.getText());
          }}
        >
          {#each app.built.doc.diagrams as _, i (i)}<option value={i}>{i + 1}</option>{/each}
        </select>
      </label>
    {/if}
    <button
      onclick={() => app.undo()}
      disabled={!app.canUndo}
      title={app.t('edit.undo')}
      aria-label={app.t('edit.undo')}
    >
      ↶
    </button>
    <button
      onclick={() => app.redo()}
      disabled={!app.canRedo}
      title={app.t('edit.redo')}
      aria-label={app.t('edit.redo')}
    >
      ↷
    </button>
    <span class="sepv"></span>
    <button aria-pressed={app.settings.view === 'graphic'} onclick={() => (app.settings.view = 'graphic')}>
      {app.t('view.graphic')}
    </button>
    <button aria-pressed={app.settings.view === 'split'} onclick={() => (app.settings.view = 'split')}>
      {app.t('view.split')}
    </button>
    <button aria-pressed={app.settings.view === 'text'} onclick={() => (app.settings.view = 'text')}>
      {app.t('view.text')}
    </button>
    <span class="sepv"></span>
    <button
      onclick={() => (app.settings.paletteOpen = !app.settings.paletteOpen)}
      aria-pressed={app.settings.paletteOpen}
      title={app.t('tb.palette')}
      aria-label={app.t('tb.palette')}
    >
      ▤
    </button>
    <button
      onclick={() => (app.settings.propsOpen = !app.settings.propsOpen)}
      aria-pressed={app.settings.propsOpen}
      title={app.t('tb.properties')}
      aria-label={app.t('tb.properties')}
    >
      ▥
    </button>
    <button onclick={() => app.fitRequest++} title={app.t('tb.fit')} aria-label={app.t('tb.fit')}>⤢</button>
    <button
      onclick={() => {
        app.settings.theme = app.dark ? 'light' : 'dark';
      }}
      title={app.t('view.theme')}
      aria-label={app.t('view.theme')}
    >
      ◐
    </button>
    <span class="sepv"></span>
    <button
      data-testid="fullscreen"
      onclick={() => void toggleFullscreen()}
      aria-pressed={fullscreen}
      title={fullscreen ? app.t('tb.fullscreenExit') : app.t('tb.fullscreen')}
      aria-label={fullscreen ? app.t('tb.fullscreenExit') : app.t('tb.fullscreen')}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        aria-hidden="true"
      >
        {#if fullscreen}
          <path d="M5 1v4H1M9 1v4h4M5 13V9H1M9 13V9h4" />
        {:else}
          <path d="M1 5V1h4M13 5V1H9M1 9v4h4M13 9v4H9" />
        {/if}
      </svg>
    </button>
  </header>

  {#if app.engineFailure}
    <div class="banner err" role="alert">{app.engineFailure}</div>
  {:else if app.type === 'other'}
    <div class="banner info">{app.t('banner.otherType')}</div>
  {:else if app.renderError}
    <button class="banner err" onclick={() => app.reveal(app.renderError!.docLine + 1)}>
      {app.t('banner.error', app.renderError.docLine + 1, app.renderError.message)}{app.stale
        ? ' · ' + app.t('banner.readonly')
        : ''}
    </button>
  {:else if app.built.errors.length}
    <button class="banner err" onclick={() => app.reveal(firstProblem.line)}>
      {app.t('banner.error', firstProblem.line, firstProblem.message)} · {app.t('banner.readonly')}
    </button>
  {:else if app.blockedIncludes > 0}
    <div class="banner warn">{app.t('banner.includesBlocked', app.blockedIncludes)}</div>
  {:else if app.unresolvedIncludes > 0}
    <div class="banner info">{app.t('banner.includesLocal', app.unresolvedIncludes)}</div>
  {:else if app.remoteActive}
    <div class="banner warn">{app.t('banner.remote', app.settings.remoteUrl)}</div>
  {/if}

  <main class="main">
    {#if app.settings.paletteOpen && showGraphic}
      <aside class="left" style:width="{app.settings.leftWidth}px" aria-label={app.t('panel.palette')}>
        <div class="tabs" role="tablist">
          <button
            role="tab"
            aria-selected={app.settings.leftTab === 'palette'}
            onclick={() => (app.settings.leftTab = 'palette')}
          >
            {app.t('panel.palette')}
          </button>
          <button
            role="tab"
            aria-selected={app.settings.leftTab === 'outline'}
            onclick={() => (app.settings.leftTab = 'outline')}
          >
            {app.t('panel.outline')}
          </button>
        </div>
        <div class="tabbody">
          {#if app.settings.leftTab === 'palette'}<Palette {app} />{:else}<Outline {app} />{/if}
        </div>
      </aside>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div
        class="rz"
        role="separator"
        aria-orientation="vertical"
        aria-label="Breite der Palette"
        aria-valuenow={Math.round(app.settings.leftWidth)}
        aria-valuemin="150"
        aria-valuemax="480"
        tabindex="0"
        onkeydown={(e) => resizeKey('left', e)}
        onpointerdown={(e) => startDrag('left', e)}
        onpointermove={moveDrag}
        onpointerup={endDrag}
      ></div>
    {/if}

    <div id="center" class="center" class:v={app.settings.split === 'v'}>
      {#if showGraphic}
        <section class="pane graphic" style:flex={showText ? 1 - app.settings.textRatio : 1} aria-label="Grafik">
          <Canvas {app} />
        </section>
      {/if}
      {#if showGraphic && showText}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
        <div
          class="rz"
          class:h={app.settings.split === 'v'}
          role="separator"
          tabindex="0"
          aria-label="Aufteilung"
          aria-valuenow={Math.round((1 - app.settings.textRatio) * 100)}
          aria-valuemin="15"
          aria-valuemax="85"
          onkeydown={(e) => resizeKey('split', e)}
          onpointerdown={(e) => startDrag('split', e)}
          onpointermove={moveDrag}
          onpointerup={endDrag}
        ></div>
      {/if}
      {#if showText}
        <section class="pane text" style:flex={showGraphic ? app.settings.textRatio : 1} aria-label="Text">
          <Editor {app} />
        </section>
      {/if}
    </div>

    {#if app.settings.propsOpen && showGraphic}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div
        class="rz"
        role="separator"
        aria-orientation="vertical"
        aria-label="Breite der Eigenschaften"
        aria-valuenow={Math.round(app.settings.rightWidth)}
        aria-valuemin="180"
        aria-valuemax="520"
        tabindex="0"
        onkeydown={(e) => resizeKey('right', e)}
        onpointerdown={(e) => startDrag('right', e)}
        onpointermove={moveDrag}
        onpointerup={endDrag}
      ></div>
      <aside class="right" style:width="{app.settings.rightWidth}px" aria-label={app.t('panel.properties')}>
        <Properties {app} />
        {#if app.settings.dev && app.mapping}
          <div class="dev" data-testid="dev-panel">
            <strong>{app.t('dev.mapped')}: {app.mapping.items.size}</strong>
            <div>
              {app.t('dev.unmapped')}: {app.mapping.unmapped.map((u) => u.id + '@' + (u.line + 1)).join(', ') || '–'}
            </div>
            <div>{app.t('dev.orphans')}: {app.mapping.orphans.join(', ') || '–'}</div>
          </div>
        {/if}
      </aside>
    {/if}
  </main>

  <footer class="status" data-testid="status">
    <span>{app.t('st.type.' + app.type)}</span>
    <span class:busy={app.rendering}>
      {app.rendering ? app.t('st.rendering') : app.stale ? app.t('st.stale') : app.t('st.ready')}
    </span>
    <span>{app.problems.length ? app.t('st.errors', app.problems.length) : app.t('st.noErrors')}</span>
    <span>{app.t('st.cursor', app.cursorLine, app.cursorCol)}</span>
    <span class="grow"></span>
    <span>{app.dirty ? app.t('st.unsaved') : app.t('st.saved')}</span>
    <span>{app.remoteActive ? app.t('st.remote', app.settings.remoteUrl) : app.t('st.engine', ENGINE_VERSION)}</span>
    <span>{app.t('st.zoom')} {Math.round(app.zoom * 100)} %</span>
  </footer>
</div>

<Overlays {app} />

<style>
  .app {
    min-width: 1024px;
    display: grid;
    grid-template-rows: auto auto 1fr auto;
    height: 100%;
  }
  .app.dropping::after {
    content: '';
    position: fixed;
    inset: 0;
    border: 4px dashed var(--accent);
    background: var(--accent-soft);
    pointer-events: none;
    z-index: 400;
  }
  .top,
  .status {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 3px 10px;
    background: var(--bg-panel);
    border-bottom: 1px solid var(--border);
  }
  .top button {
    padding: 3px 9px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 5px;
  }
  .top button[aria-pressed='true'] {
    background: var(--accent);
    color: var(--accent-fg);
    border-color: var(--accent);
  }
  .top button:disabled {
    opacity: 0.4;
  }
  .brand {
    margin-right: 6px;
  }
  .file {
    color: var(--fg-muted);
    max-width: 260px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .grow {
    flex: 1;
  }
  .sepv {
    width: 1px;
    height: 18px;
    background: var(--border);
  }
  .status {
    border-top: 1px solid var(--border);
    border-bottom: 0;
    color: var(--fg-muted);
    font-size: 12px;
    gap: 16px;
  }
  .status .busy {
    color: var(--accent);
  }
  .banner {
    padding: 5px 12px;
    text-align: left;
    border: 0;
    border-bottom: 1px solid var(--border);
    width: 100%;
  }
  .banner.err {
    background: color-mix(in srgb, var(--danger) 16%, var(--bg-panel));
    color: var(--fg);
    border-left: 4px solid var(--danger);
  }
  .banner.warn {
    background: var(--warn-bg);
    color: var(--warn);
  }
  .banner.info {
    background: var(--bg-hover);
    color: var(--fg-muted);
  }
  button.banner {
    cursor: pointer;
  }
  .main {
    display: flex;
    min-height: 0;
    min-width: 0;
  }
  .left,
  .right {
    background: var(--bg-panel);
    display: flex;
    flex-direction: column;
    min-height: 0;
    flex: none;
  }
  .tabs {
    display: flex;
    border-bottom: 1px solid var(--border);
  }
  .tabs button {
    flex: 1;
    padding: 6px;
    background: none;
    border: 0;
    border-bottom: 2px solid transparent;
  }
  .tabs button[aria-selected='true'] {
    border-bottom-color: var(--accent);
    font-weight: 600;
  }
  .tabbody {
    flex: 1;
    min-height: 0;
  }
  .rz {
    width: 5px;
    flex: none;
    cursor: col-resize;
    background: var(--border);
    touch-action: none;
  }
  .rz.h {
    width: auto;
    height: 5px;
    cursor: row-resize;
  }
  .rz:hover,
  .rz:focus-visible {
    background: var(--accent);
  }
  .center {
    flex: 1;
    display: flex;
    min-width: 0;
    min-height: 0;
  }
  .center.v {
    flex-direction: column;
  }
  .pane {
    min-width: 0;
    min-height: 0;
    flex: 1;
    overflow: hidden;
  }
  .dev {
    border-top: 1px solid var(--border);
    padding: 8px 10px;
    font-size: 11px;
    font-family: var(--mono);
    overflow: auto;
    max-height: 30%;
  }
</style>

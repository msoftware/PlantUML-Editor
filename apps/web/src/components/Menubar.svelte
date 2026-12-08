<script lang="ts">
  import type { AppState } from '../lib/state.svelte';
  import * as act from '../lib/actions';
  import { openFileDialog, hasDirPicker } from '../lib/files';

  let { app }: { app: AppState } = $props();

  interface Entry {
    label: string;
    run?: () => void;
    key?: string;
    disabled?: boolean;
    checked?: boolean;
    sep?: boolean;
  }
  interface Menu {
    id: string;
    label: string;
    items: Entry[];
  }

  let open = $state<string | null>(null);
  const t = (k: string) => app.t(k);

  async function openFile() {
    if (app.dirty && !confirmDiscard()) return;
    const f = await openFileDialog();
    if (f) {
      app.loadRaw(f);
      app.toast(app.t('toast.loaded', f.name));
    }
  }
  const confirmDiscard = () => window.confirm(app.t('dlg.unsavedBody'));

  const menus = $derived<Menu[]>([
    {
      id: 'file',
      label: t('menu.file'),
      items: [
        { label: t('file.new'), run: () => (app.dialog = { name: 'new' }) },
        { label: t('file.open'), key: 'Ctrl+O', run: () => void openFile() },
        { label: t('file.save'), key: 'Ctrl+S', run: () => void app.save(false) },
        { label: t('file.saveAs'), key: 'Ctrl+Shift+S', run: () => void app.save(true) },
        { sep: true, label: '' },
        { label: t('file.importClipboard'), run: () => (app.dialog = { name: 'import' }) },
        { sep: true, label: '' },
        { label: t('file.exportSvg'), run: () => (app.dialog = { name: 'exportSvg' }) },
        { label: t('file.exportPng'), run: () => (app.dialog = { name: 'exportPng' }) },
        { label: t('file.exportPuml'), run: () => act.exportPuml(app) },
        { sep: true, label: '' },
        { label: t('file.copySvg'), run: () => void act.copyAsSvg(app) },
        { label: t('file.copyPng'), run: () => void act.copyAsPng(app) },
        { label: t('file.copyMarkdown'), run: () => void act.copyAsMarkdown(app) },
        { label: t('file.share'), run: () => void act.copyShareLink(app) },
      ],
    },
    {
      id: 'edit',
      label: t('menu.edit'),
      items: [
        { label: t('edit.undo'), key: 'Ctrl+Z', run: () => app.undo(), disabled: !app.canUndo },
        { label: t('edit.redo'), key: 'Ctrl+Y', run: () => app.redo(), disabled: !app.canRedo },
        { sep: true, label: '' },
        {
          label: t('edit.cut'),
          key: 'Ctrl+X',
          run: () => void act.copySelection(app, true),
          disabled: !app.selection.length,
        },
        {
          label: t('edit.copy'),
          key: 'Ctrl+C',
          run: () => void act.copySelection(app),
          disabled: !app.selection.length,
        },
        { label: t('edit.paste'), key: 'Ctrl+V', run: () => void act.pasteFromClipboard(app) },
        {
          label: t('edit.duplicate'),
          key: 'Ctrl+D',
          run: () => act.duplicateSelection(app),
          disabled: !app.selection.length,
        },
        { label: t('edit.delete'), key: 'Entf', run: () => act.deleteSelection(app), disabled: !app.selection.length },
      ],
    },
    {
      id: 'view',
      label: t('menu.view'),
      items: [
        {
          label: t('view.graphic'),
          run: () => (app.settings.view = 'graphic'),
          checked: app.settings.view === 'graphic',
        },
        { label: t('view.text'), run: () => (app.settings.view = 'text'), checked: app.settings.view === 'text' },
        { label: t('view.split'), run: () => (app.settings.view = 'split'), checked: app.settings.view === 'split' },
        { label: t('view.splitH'), run: () => (app.settings.split = 'h'), checked: app.settings.split === 'h' },
        { label: t('view.splitV'), run: () => (app.settings.split = 'v'), checked: app.settings.split === 'v' },
        { sep: true, label: '' },
        { label: t('view.zoomIn'), key: 'Ctrl++', run: () => (app.zoom = Math.min(8, app.zoom * 1.2)) },
        { label: t('view.zoomOut'), key: 'Ctrl+-', run: () => (app.zoom = Math.max(0.1, app.zoom / 1.2)) },
        { label: t('view.zoomFit'), key: 'Ctrl+0', run: () => app.fitRequest++ },
        { label: t('view.zoom100'), run: () => (app.zoom = 1) },
        { sep: true, label: '' },
        {
          label: t('view.themeSystem'),
          run: () => (app.settings.theme = 'system'),
          checked: app.settings.theme === 'system',
        },
        {
          label: t('view.themeLight'),
          run: () => (app.settings.theme = 'light'),
          checked: app.settings.theme === 'light',
        },
        {
          label: t('view.themeDark'),
          run: () => (app.settings.theme = 'dark'),
          checked: app.settings.theme === 'dark',
        },
        { sep: true, label: '' },
        { label: 'Deutsch', run: () => (app.settings.lang = 'de'), checked: app.settings.lang === 'de' },
        { label: 'English', run: () => (app.settings.lang = 'en'), checked: app.settings.lang === 'en' },
        { sep: true, label: '' },
        { label: t('view.dev'), run: () => (app.settings.dev = !app.settings.dev), checked: app.settings.dev },
      ],
    },
    {
      id: 'diagram',
      label: t('menu.diagram'),
      items: [
        { label: t('diagram.renderServer'), run: () => (app.dialog = { name: 'server' }) },
        { label: t('diagram.settings'), run: () => (app.dialog = { name: 'settings' }) },
      ],
    },
    {
      id: 'help',
      label: t('menu.help'),
      items: [
        { label: t('help.shortcuts'), run: () => (app.dialog = { name: 'shortcuts' }) },
        { label: t('help.about'), run: () => (app.dialog = { name: 'about' }) },
      ],
    },
  ]);

  void hasDirPicker;

  function onKey(ev: KeyboardEvent, id: string) {
    const ids = menus.map((m) => m.id);
    const i = ids.indexOf(id);
    if (ev.key === 'ArrowRight') ((open = ids[(i + 1) % ids.length]), ev.preventDefault());
    else if (ev.key === 'ArrowLeft') ((open = ids[(i + ids.length - 1) % ids.length]), ev.preventDefault());
    else if (ev.key === 'Escape') open = null;
  }

  function run(e: Entry) {
    if (e.disabled) return;
    open = null;
    e.run?.();
  }
</script>

<svelte:window
  onpointerdown={(e) => {
    if (!(e.target as HTMLElement).closest?.('.menubar')) open = null;
  }}
/>

<nav class="menubar" aria-label={app.t('app.name')}>
  {#each menus as m (m.id)}
    <div class="menu">
      <button
        class="top"
        aria-haspopup="menu"
        aria-expanded={open === m.id}
        onclick={() => (open = open === m.id ? null : m.id)}
        onpointerenter={() => {
          if (open) open = m.id;
        }}
        onkeydown={(e) => onKey(e, m.id)}
      >
        {m.label}
      </button>
      {#if open === m.id}
        <div class="dd" role="menu">
          {#each m.items as e, i (i)}
            {#if e.sep}
              <hr />
            {:else}
              <button role="menuitem" disabled={e.disabled} onclick={() => run(e)} onkeydown={(ev) => onKey(ev, m.id)}>
                <span class="chk">{e.checked ? '✓' : ''}</span>
                <span class="lab">{e.label}</span>
                <span class="key">{e.key ?? ''}</span>
              </button>
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  {/each}
</nav>

<style>
  .menubar {
    display: flex;
    gap: 2px;
  }
  .menu {
    position: relative;
  }
  .top {
    background: none;
    border: 0;
    padding: 4px 10px;
    border-radius: 4px;
  }
  .top:hover,
  .top[aria-expanded='true'] {
    background: var(--bg-hover);
  }
  .dd {
    position: absolute;
    z-index: 50;
    top: 100%;
    left: 0;
    min-width: 240px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 6px;
    box-shadow: var(--shadow);
    padding: 4px;
  }
  .dd button {
    display: grid;
    grid-template-columns: 18px 1fr auto;
    gap: 6px;
    width: 100%;
    text-align: left;
    background: none;
    border: 0;
    padding: 5px 8px;
    border-radius: 4px;
  }
  .dd button:hover:not(:disabled) {
    background: var(--accent);
    color: var(--accent-fg);
  }
  .dd button:disabled {
    color: var(--fg-muted);
    cursor: default;
  }
  .key {
    color: var(--fg-muted);
    font-size: 11px;
  }
  .dd button:hover:not(:disabled) .key {
    color: inherit;
  }
  hr {
    border: 0;
    border-top: 1px solid var(--border);
    margin: 4px 0;
  }
</style>

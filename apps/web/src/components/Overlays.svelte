<script lang="ts">
  import { tick } from 'svelte';
  import { APP_VERSION, ENGINE_VERSION, type AppState } from '../lib/state.svelte';
  import * as act from '../lib/actions';
  import { TEMPLATES, type Draft } from '../lib/files';
  import { RemoteRenderer } from '@puml/renderer';

  let { app }: { app: AppState } = $props();
  const t = (k: string, ...a: (string | number)[]) => app.t(k, ...a);

  // ------------------------------------------------------------ Kontextmenü
  function runMenu(item: { action: string; arg?: unknown }) {
    app.menu = null;
    switch (item.action) {
      case 'cmd':
        app.run(item.arg as import('@puml/core-edit').Command);
        break;
      case 'delete':
        act.deleteSelection(app);
        break;
      case 'copy':
        void act.copySelection(app);
        break;
      case 'paste':
        void act.pasteFromClipboard(app);
        break;
      case 'duplicate':
        act.duplicateSelection(app);
        break;
      case 'show-in-text': {
        const m = app.built.model;
        const e = m.type !== 'other' ? m.byId.get(app.selection[0]) : undefined;
        if (e) app.reveal(e.firstLine + 1);
        break;
      }
      case 'inline-edit':
        if (app.selection[0]) act.startInlineEdit(app, app.selection[0]);
        break;
      case 'add-member':
        act.startMemberEdit(app, app.selection[0], null);
        break;
    }
  }

  // ------------------------------------------------------------ Inline-Eingabe
  let inlineEl = $state<HTMLInputElement | HTMLTextAreaElement | null>(null);
  $effect(() => {
    if (app.inlineEdit && inlineEl) {
      inlineEl.focus();
      inlineEl.select();
    }
  });
  function inlineKey(ev: KeyboardEvent) {
    const ie = app.inlineEdit;
    if (!ie) return;
    if (ev.key === 'Escape') {
      app.inlineEdit = null;
      ev.preventDefault();
    } else if (ev.key === 'Enter' && !(ie.multiline && ev.shiftKey)) {
      ev.preventDefault();
      finishInline((ev.currentTarget as HTMLInputElement).value);
    }
  }
  function finishInline(v: string) {
    const ie = app.inlineEdit;
    if (!ie) return;
    if (ie.kind.startsWith('member:')) act.commitMemberEdit(app, v);
    else act.commitInlineEdit(app, v);
  }
  const inlineStyle = $derived.by(() => {
    const ie = app.inlineEdit;
    if (!ie || !app.ix.stage) return '';
    const r = app.ix.stage.getBoundingClientRect();
    const z = app.zoom;
    const w = Math.max(160, ie.rect.w * z + 40);
    return `left:${r.left + ie.rect.x * z - 8}px;top:${r.top + ie.rect.y * z - 4}px;width:${w}px;`;
  });

  // ------------------------------------------------------------ Dialoge
  let dlgEl = $state<HTMLDivElement | null>(null);
  $effect(() => {
    if (app.dialog)
      tick().then(() => dlgEl?.querySelector<HTMLElement>('input, select, textarea, button.primary')?.focus());
  });
  function dlgKey(ev: KeyboardEvent) {
    if (ev.key === 'Escape') app.dialog = null;
    if (ev.key === 'Tab' && dlgEl) {
      const f = [...dlgEl.querySelectorAll<HTMLElement>('button, input, select, textarea')].filter(
        (x) => !x.hasAttribute('disabled'),
      );
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (ev.shiftKey && document.activeElement === first) (last.focus(), ev.preventDefault());
      else if (!ev.shiftKey && document.activeElement === last) (first.focus(), ev.preventDefault());
    }
  }

  let importText = $state('');
  let importError = $state('');
  let pngScale = $state(2);
  let pngBg = $state<'white' | 'transparent'>('white');
  let embed = $state(true);
  let serverUrl = $state('');
  let serverUse = $state(false);
  let serverMsg = $state('');
  let debounce = $state(150);
  let confirmDelete = $state(true);
  let allowRemote = $state(false);
  let renameValue = $state('');
  $effect(() => {
    if (app.dialog?.name === 'server') {
      serverUrl = app.settings.remoteUrl;
      serverUse = app.settings.remoteUse;
      serverMsg = '';
    }
    if (app.dialog?.name === 'settings') {
      debounce = app.settings.debounce;
      confirmDelete = app.settings.confirmDelete;
      allowRemote = app.settings.allowRemoteIncludes;
    }
    if (app.dialog?.name === 'rename') renameValue = (app.dialog.data as { old: string }).old;
    if (app.dialog?.name === 'import') {
      importText = '';
      importError = '';
    }
  });

  async function testServer() {
    serverMsg = '…';
    try {
      const r = await new RemoteRenderer(serverUrl).render(['@startuml', 'A -> B', '@enduml']);
      serverMsg = r.svg.includes('<svg') ? t('dlg.serverOk') : 'Keine SVG-Antwort';
    } catch (e) {
      serverMsg = (e as Error).message;
    }
  }
  function saveServer() {
    app.settings.remoteUrl = serverUrl.trim();
    app.settings.remoteUse = serverUse && /^https?:\/\//.test(serverUrl.trim());
    app.saveSettings();
    app.applyRenderBackend();
    app.dialog = null;
  }
  const shortcuts: [string, string][] = [
    ['Ctrl+Z / Ctrl+Y', 'edit.undo'],
    ['Ctrl+S', 'file.save'],
    ['Ctrl+C / X / V / D', 'edit.copy'],
    ['Entf', 'edit.delete'],
    ['F2', 'menu.rename'],
    ['Esc', 'dlg.cancel'],
    ['Ctrl + Mausrad', 'view.zoomIn'],
    ['Leertaste + Ziehen', 'cv.zoomHint'],
    ['Tab / Umschalt+Tab', 'cv.selectNext'],
    ['Alt + ↑ / ↓', 'cv.moveByKey'],
    ['Strg+/', 'tx.toggleComment'],
    ['?', 'dlg.shortcutsTitle'],
  ];
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape') {
      if (app.menu) app.menu = null;
      else if (app.ix.cancel()) e.preventDefault();
    }
  }}
/>

{#if app.menu}
  <div class="ctx" role="menu" style:left="{app.menu.x}px" style:top="{app.menu.y}px">
    {#each app.menu.items as it, i (i)}
      {#if it.separator}
        <hr />
      {:else}
        <button role="menuitem" disabled={it.disabled} onclick={() => runMenu(it)}>{t(it.label)}</button>
      {/if}
    {/each}
  </div>
{/if}

{#if app.inlineEdit}
  {#if app.inlineEdit.multiline}
    <textarea
      class="inline"
      data-testid="inline-edit"
      style={inlineStyle}
      bind:this={inlineEl}
      value={app.inlineEdit.value}
      rows="3"
      onkeydown={inlineKey}
      onblur={(e) => finishInline(e.currentTarget.value)}
      aria-label={t('inline.hint')}></textarea>
  {:else}
    <input
      class="inline"
      data-testid="inline-edit"
      style={inlineStyle}
      bind:this={inlineEl}
      value={app.inlineEdit.value}
      onkeydown={inlineKey}
      onblur={(e) => finishInline(e.currentTarget.value)}
      aria-label={t('inline.hint')}
    />
  {/if}
{/if}

{#if app.ix.ghost}
  <div class="ghost" style:left="{app.ix.ghost.x + 10}px" style:top="{app.ix.ghost.y + 10}px">
    {@html app.ix.ghost.icon}
    <span>{app.ix.ghost.label}</span>
  </div>
{/if}

<div class="toasts" aria-live="polite">
  {#each app.toasts as x (x.id)}
    <div class="toast" class:err={x.kind === 'error'} role={x.kind === 'error' ? 'alert' : 'status'}>{x.text}</div>
  {/each}
</div>

{#if app.dialog}
  {@const d = app.dialog}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="backdrop"
    onkeydown={dlgKey}
    onpointerdown={(e) => {
      if (e.target === e.currentTarget) app.dialog = null;
    }}
  >
    <div class="dlg" role="dialog" aria-modal="true" aria-label={d.name} bind:this={dlgEl}>
      {#if d.name === 'new'}
        <h2>{t('dlg.newTitle')}</h2>
        <div class="list">
          {#each TEMPLATES as tp (tp.id)}
            <button
              onclick={() => {
                app.newFrom(tp.id);
                app.dialog = null;
              }}
            >
              {t(tp.label)}
            </button>
          {/each}
        </div>
      {:else if d.name === 'import'}
        <h2>{t('dlg.importTitle')}</h2>
        <p>{t('dlg.importHint')}</p>
        <textarea rows="8" bind:value={importText}></textarea>
        {#if importError}<p class="err">{importError}</p>{/if}
        <div class="row">
          <button onclick={() => (app.dialog = null)}>{t('dlg.cancel')}</button>
          <button
            class="primary"
            onclick={() => {
              if (act.importFromString(app, importText)) app.dialog = null;
              else importError = t('dlg.importFail');
            }}
          >
            {t('dlg.ok')}
          </button>
        </div>
      {:else if d.name === 'exportSvg'}
        <h2>{t('file.exportSvg')}</h2>
        <label class="chk"><input type="checkbox" bind:checked={embed} /> {t('dlg.exportSource')}</label>
        <div class="row">
          <button onclick={() => (app.dialog = null)}>{t('dlg.cancel')}</button>
          <button
            class="primary"
            onclick={() => {
              act.exportSvg(app, embed);
              app.dialog = null;
            }}
          >
            {t('dlg.ok')}
          </button>
        </div>
      {:else if d.name === 'exportPng'}
        <h2>{t('dlg.pngTitle')}</h2>
        <label>
          {t('dlg.pngScale')}
          <select bind:value={pngScale}>
            <option value={1}>1×</option><option value={2}>2×</option><option value={3}>3×</option>
          </select>
        </label>
        <label>
          {t('dlg.pngBg')}
          <select bind:value={pngBg}>
            <option value="white">{t('dlg.pngWhite')}</option><option value="transparent">
              {t('dlg.pngTransparent')}
            </option>
          </select>
        </label>
        <div class="row">
          <button onclick={() => (app.dialog = null)}>{t('dlg.cancel')}</button>
          <button
            class="primary"
            onclick={() => {
              void act.exportPng(app, pngScale, pngBg);
              app.dialog = null;
            }}
          >
            {t('dlg.ok')}
          </button>
        </div>
      {:else if d.name === 'confirmDelete'}
        {@const data = d.data as { cmd: import('@puml/core-edit').Command; lines: number }}
        <h2>{t('dlg.deleteTitle')}</h2>
        <p>{t('dlg.deleteBody', data.lines)}</p>
        <div class="row">
          <button onclick={() => (app.dialog = null)}>{t('dlg.cancel')}</button>
          <button
            class="primary danger"
            onclick={() => {
              const cmd = data.cmd;
              app.dialog = null;
              app.run(cmd, 'Löschen');
              app.selection = [];
            }}
          >
            {t('dlg.delete')}
          </button>
        </div>
      {:else if d.name === 'recover'}
        {@const draft = d.data as Draft}
        <h2>{t('dlg.recoverTitle')}</h2>
        <p>{t('dlg.recoverBody', new Date(draft.time).toLocaleString())}</p>
        <div class="row">
          <button onclick={() => (app.dialog = null)}>{t('dlg.discard')}</button>
          <button
            class="primary"
            onclick={() => {
              app.loadRaw({ name: draft.name, raw: draft.text, handle: null, lastModified: 0 });
              app.dialog = null;
            }}
          >
            {t('dlg.recover')}
          </button>
        </div>
      {:else if d.name === 'link'}
        {@const url = d.data as string}
        <h2>{t('dlg.linkTitle')}</h2>
        <p>{t('dlg.linkBody')}</p>
        <code class="url">{url}</code>
        <div class="row">
          <button onclick={() => (app.dialog = null)}>{t('dlg.cancel')}</button>
          <button
            class="primary"
            onclick={() => {
              const target = url;
              app.dialog = null;
              window.open(target, '_blank', 'noopener,noreferrer');
            }}
          >
            {t('dlg.open')}
          </button>
        </div>
      {:else if d.name === 'server'}
        <h2>{t('dlg.serverTitle')}</h2>
        <label class="chk"><input type="checkbox" bind:checked={serverUse} /> {t('dlg.serverUse')}</label>
        <label>
          {t('dlg.serverUrl')}<input type="url" placeholder="http://localhost:8080/plantuml" bind:value={serverUrl} />
        </label>
        <p class="warn">{t('dlg.serverWarn')}</p>
        {#if serverMsg}<p>{serverMsg}</p>{/if}
        <div class="row">
          <button onclick={testServer} disabled={!serverUrl}>{t('dlg.serverTest')}</button>
          <button onclick={() => (app.dialog = null)}>{t('dlg.cancel')}</button>
          <button class="primary" onclick={saveServer}>{t('dlg.ok')}</button>
        </div>
      {:else if d.name === 'settings'}
        <h2>{t('dlg.settingsTitle')}</h2>
        <label>{t('dlg.debounce')}<input type="number" min="0" max="2000" step="50" bind:value={debounce} /></label>
        <label class="chk"><input type="checkbox" bind:checked={confirmDelete} /> {t('dlg.confirmDelete')}</label>
        <label class="chk"><input type="checkbox" bind:checked={allowRemote} /> {t('dlg.allowRemoteIncludes')}</label>
        <div class="row">
          <button onclick={() => (app.dialog = null)}>{t('dlg.cancel')}</button>
          <button
            class="primary"
            onclick={() => {
              app.settings.debounce = debounce;
              app.settings.confirmDelete = confirmDelete;
              app.settings.allowRemoteIncludes = allowRemote;
              app.scheduleRender(0);
              app.saveSettings();
              app.dialog = null;
            }}
          >
            {t('dlg.ok')}
          </button>
        </div>
      {:else if d.name === 'rename'}
        {@const rd = d.data as { id: string; old: string; domain: string }}
        <h2>{t('dlg.renameTitle')}</h2>
        <label>{t('dlg.renameHint')}<input type="text" bind:value={renameValue} /></label>
        <div class="row">
          <button onclick={() => (app.dialog = null)}>{t('dlg.cancel')}</button>
          <button
            class="primary"
            onclick={() => {
              const nv = renameValue.trim();
              const { domain, old, id } = rd;
              app.dialog = null;
              if (!nv || nv === old) return;
              app.run(
                domain === 'sequence'
                  ? { domain: 'sequence', cmd: { type: 'RenameParticipant', name: old, newName: nv, mode: 'id' } }
                  : { domain: 'class', cmd: { type: 'Rename', id, newName: nv, mode: 'id' } },
                'Umbenennen',
              );
            }}
          >
            {t('dlg.ok')}
          </button>
        </div>
      {:else if d.name === 'external'}
        {@const ed = d.data as { name: string; lastModified: number }}
        <h2>{t('dlg.externalTitle')}</h2>
        <p>{t('dlg.externalBody')}</p>
        <div class="row">
          <button
            onclick={() => {
              app.keepExternal(ed.lastModified);
              app.dialog = null;
            }}
          >
            {t('dlg.keep')}
          </button>
          <button
            class="primary"
            onclick={() => {
              app.dialog = null;
              void app.reloadFromDisk();
            }}
          >
            {t('dlg.reload')}
          </button>
        </div>
      {:else if d.name === 'shortcuts'}
        <h2>{t('dlg.shortcutsTitle')}</h2>
        <table>
          <tbody>
            {#each shortcuts as [k, l] (k)}
              <tr><td><kbd>{k}</kbd></td><td>{t(l)}</td></tr>
            {/each}
          </tbody>
        </table>
        <div class="row"><button class="primary" onclick={() => (app.dialog = null)}>{t('dlg.close')}</button></div>
      {:else if d.name === 'about'}
        <h2>{t('dlg.aboutTitle')}</h2>
        <p>{t('dlg.aboutBody')}</p>
        <p data-testid="about-version">
          {t('dlg.aboutVersion', APP_VERSION)}<br />
          {t('dlg.aboutEngine', ENGINE_VERSION)}
        </p>
        <div class="row"><button class="primary" onclick={() => (app.dialog = null)}>{t('dlg.close')}</button></div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .ctx {
    position: fixed;
    z-index: 100;
    min-width: 200px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 6px;
    box-shadow: var(--shadow);
    padding: 4px;
    max-height: 70vh;
    overflow: auto;
  }
  .ctx button {
    display: block;
    width: 100%;
    text-align: left;
    background: none;
    border: 0;
    padding: 5px 10px;
    border-radius: 4px;
  }
  .ctx button:hover:not(:disabled) {
    background: var(--accent);
    color: var(--accent-fg);
  }
  .ctx hr {
    border: 0;
    border-top: 1px solid var(--border);
    margin: 4px 0;
  }
  .inline {
    position: fixed;
    z-index: 90;
    padding: 3px 6px;
    background: var(--bg-input);
    border: 2px solid var(--accent);
    border-radius: 4px;
  }
  .ghost {
    position: fixed;
    z-index: 200;
    pointer-events: none;
    background: var(--bg-panel);
    border: 1px solid var(--accent);
    border-radius: 6px;
    padding: 2px 6px;
    display: flex;
    align-items: center;
    gap: 6px;
    box-shadow: var(--shadow);
    opacity: 0.92;
  }
  .toasts {
    position: fixed;
    right: 14px;
    bottom: 40px;
    z-index: 300;
    display: grid;
    gap: 6px;
    max-width: 420px;
  }
  .toast {
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-left: 4px solid var(--accent);
    padding: 8px 12px;
    border-radius: 6px;
    box-shadow: var(--shadow);
  }
  .toast.err {
    border-left-color: var(--danger);
  }
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 150;
    background: rgba(0, 0, 0, 0.4);
    display: grid;
    place-items: center;
  }
  .dlg {
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 10px;
    box-shadow: var(--shadow);
    padding: 16px 20px;
    min-width: 360px;
    max-width: min(560px, 92vw);
    display: grid;
    gap: 10px;
  }
  .dlg h2 {
    margin: 0;
    font-size: 16px;
  }
  .dlg label {
    display: grid;
    gap: 3px;
  }
  .dlg label.chk {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .dlg input[type='url'],
  .dlg input[type='number'],
  .dlg select,
  .dlg textarea {
    padding: 4px 6px;
    background: var(--bg-input);
    border: 1px solid var(--border);
    border-radius: 4px;
    width: 100%;
  }
  .dlg .row {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }
  .dlg button {
    padding: 5px 12px;
    border: 1px solid var(--border);
    border-radius: 5px;
    background: var(--bg-panel);
  }
  .dlg button.primary {
    background: var(--accent);
    color: var(--accent-fg);
    border-color: var(--accent);
  }
  .dlg button.danger {
    background: var(--danger);
    border-color: var(--danger);
  }
  .list {
    display: grid;
    gap: 6px;
  }
  .list button {
    text-align: left;
  }
  .warn {
    color: var(--warn);
    background: var(--warn-bg);
    padding: 6px 8px;
    border-radius: 5px;
    margin: 0;
  }
  .err {
    color: var(--danger);
    margin: 0;
  }
  .url {
    word-break: break-all;
    background: var(--bg-hover);
    padding: 6px;
    border-radius: 4px;
  }
  kbd {
    font-family: var(--mono);
    background: var(--bg-hover);
    padding: 1px 5px;
    border-radius: 3px;
  }
  td {
    padding: 2px 10px 2px 0;
  }
</style>

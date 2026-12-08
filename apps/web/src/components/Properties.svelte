<script lang="ts">
  import { MODULES, type PropertyField } from '@puml/ui';
  import { COLOR_NAMES } from '@puml/lang-plantuml';
  import type { AppState } from '../lib/state.svelte';

  let { app }: { app: AppState } = $props();

  const mod = $derived(app.type === 'other' ? null : MODULES[app.type]);
  // Felder werden aus dem Modell abgeleitet (PR-01); jede Änderung ist ein eigener Undo-Schritt
  const fields = $derived(mod && app.selection.length ? mod.propertyFields(app.built, app.selection) : []);
  const diagFields = $derived(mod ? mod.diagramFields(app.built) : []);

  function commit(f: PropertyField, v: string | boolean) {
    const cmd = f.apply(v);
    app.run(cmd);
  }

  function firstLine(): number | null {
    const m = app.built.model;
    if (m.type === 'other' || !app.selection.length) return null;
    const e = m.byId.get(app.selection[0]);
    return e ? e.firstLine + 1 : null;
  }
</script>

{#snippet field(f: PropertyField)}
  <label class="f">
    <span class="l">
      {app.t(f.label)}{#if f.mixed}
        <em>({app.t('prop.mixed')})</em>{/if}
    </span>
    {#if f.type === 'text'}
      <input
        type="text"
        value={f.mixed ? '' : String(f.value)}
        placeholder={f.mixed ? app.t('prop.mixed') : (f.placeholder ?? '')}
        disabled={!app.editable}
        onchange={(e) => commit(f, e.currentTarget.value)}
      />
    {:else if f.type === 'textarea'}
      <textarea
        rows="3"
        disabled={!app.editable}
        value={String(f.value)}
        onchange={(e) => commit(f, e.currentTarget.value)}></textarea>
    {:else if f.type === 'select'}
      <select disabled={!app.editable} value={String(f.value)} onchange={(e) => commit(f, e.currentTarget.value)}>
        {#if f.mixed}<option value="" selected>{app.t('prop.mixed')}</option>{/if}
        {#each f.options ?? [] as o (o.value)}
          <option value={o.value} selected={!f.mixed && o.value === f.value}>{o.label}</option>
        {/each}
      </select>
    {:else if f.type === 'checkbox'}
      <input
        type="checkbox"
        checked={!!f.value}
        disabled={!app.editable}
        onchange={(e) => commit(f, e.currentTarget.checked)}
      />
    {:else if f.type === 'color'}
      <span class="color">
        <input
          type="text"
          value={f.mixed ? '' : String(f.value)}
          placeholder="#lightblue"
          list="puml-colors"
          disabled={!app.editable}
          onchange={(e) => commit(f, e.currentTarget.value)}
        />
        <input
          type="color"
          aria-label={app.t(f.label)}
          disabled={!app.editable}
          value={/^#[0-9a-f]{6}$/i.test(String(f.value)) ? String(f.value) : '#ffffff'}
          onchange={(e) => commit(f, e.currentTarget.value)}
        />
      </span>
    {/if}
  </label>
{/snippet}

<datalist id="puml-colors">
  {#each COLOR_NAMES as c (c)}<option value={'#' + c}></option>{/each}
</datalist>

<div class="props" data-testid="properties">
  {#if app.selection.length === 0}
    <p class="muted">{app.t('prop.none')}</p>
  {:else}
    <h3>{app.selection.length > 1 ? app.t('prop.multi', app.selection.length) : app.selection[0]}</h3>
    {#each fields as f (f.key)}
      {@render field(f)}
    {/each}
    {#if firstLine()}
      <button class="link" onclick={() => app.reveal(firstLine()!)}>{app.t('prop.showInText')}</button>
    {/if}
  {/if}
  {#if mod}
    <h3 class="sep">{app.t('panel.diagramProps')}</h3>
    {#each diagFields as f (f.key)}
      {@render field(f)}
    {/each}
  {/if}
</div>

<style>
  .props {
    padding: 8px 10px;
    overflow: auto;
    height: 100%;
  }
  h3 {
    margin: 4px 0 8px;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--fg-muted);
    overflow-wrap: anywhere;
  }
  h3.sep {
    margin-top: 16px;
    border-top: 1px solid var(--border);
    padding-top: 10px;
  }
  .f {
    display: grid;
    gap: 2px;
    margin-bottom: 8px;
  }
  .l {
    color: var(--fg-muted);
    font-size: 11px;
  }
  input[type='text'],
  select,
  textarea {
    width: 100%;
    padding: 3px 6px;
    background: var(--bg-input);
    border: 1px solid var(--border);
    border-radius: 4px;
  }
  .color {
    display: flex;
    gap: 4px;
  }
  .color input[type='color'] {
    width: 34px;
    padding: 0;
    border: 1px solid var(--border);
    background: none;
  }
  .muted {
    color: var(--fg-muted);
  }
  .link {
    background: none;
    border: 0;
    color: var(--accent);
    padding: 0;
    text-decoration: underline;
  }
</style>

<script lang="ts">
  import { MODULES, type PaletteItem } from '@puml/ui';
  import type { AppState } from '../lib/state.svelte';

  let { app }: { app: AppState } = $props();
  let q = $state('');

  const groups = $derived.by(() => {
    const t = app.type;
    if (t === 'other') return [];
    const needle = q.trim().toLowerCase();
    return MODULES[t]
      .palette()
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (i) => !needle || app.t(i.label).toLowerCase().includes(needle) || i.source.toLowerCase().includes(needle),
        ),
      }))
      .filter((g) => g.items.length);
  });

  let collapsed = $state<Record<string, boolean>>({});

  function down(item: PaletteItem, ev: PointerEvent) {
    if (ev.button !== 0 || !app.interactive) return;
    ev.preventDefault();
    app.ix.startPalette(item, ev, app.t(item.label));
  }

  /** Tastaturbedienung: Enter fügt am Ende ein (PL-03, NF-30). */
  function key(item: PaletteItem, ev: KeyboardEvent) {
    if ((ev.key !== 'Enter' && ev.key !== ' ') || !app.editable) return;
    ev.preventDefault();
    app.ix.insertFromPalette(item);
  }
</script>

<div class="palette" data-testid="palette">
  <input type="search" placeholder={app.t('pal.search')} bind:value={q} aria-label={app.t('pal.search')} />
  {#if app.type === 'other'}
    <p class="muted">{app.t('banner.otherType')}</p>
  {:else if !groups.length}
    <p class="muted">{app.t('pal.none')}</p>
  {/if}
  {#each groups as g (g.id)}
    <section>
      <button class="gh" aria-expanded={!collapsed[g.id]} onclick={() => (collapsed[g.id] = !collapsed[g.id])}>
        <span>{collapsed[g.id] ? '▸' : '▾'}</span>
        {app.t(g.label)}
      </button>
      {#if !collapsed[g.id]}
        <div class="items">
          {#each g.items as it (it.id)}
            <button
              class="item"
              title={it.source}
              disabled={!app.editable}
              data-testid={'pal-' + it.id}
              onpointerdown={(e) => down(it, e)}
              onkeydown={(e) => key(it, e)}
            >
              <span class="icon">{@html it.icon}</span>
              <span class="lbl">{app.t(it.label)}</span>
            </button>
          {/each}
        </div>
      {/if}
    </section>
  {/each}
</div>

<style>
  .palette {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    overflow: auto;
    height: 100%;
  }
  input[type='search'] {
    width: 100%;
    padding: 4px 6px;
    background: var(--bg-input);
    border: 1px solid var(--border);
    border-radius: 4px;
  }
  .gh {
    width: 100%;
    text-align: left;
    background: none;
    border: 0;
    font-weight: 600;
    padding: 4px 0;
    color: var(--fg);
  }
  .items {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
    gap: 6px;
  }
  .item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 6px 2px;
    background: var(--bg-panel);
    border: 1px solid var(--border);
    border-radius: 6px;
    cursor: grab;
    touch-action: none;
    user-select: none;
  }
  .item:hover:not(:disabled) {
    background: var(--bg-hover);
    border-color: var(--accent);
  }
  .item:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .icon {
    background: #fff;
    border-radius: 3px;
    line-height: 0;
  }
  .lbl {
    font-size: 11px;
    text-align: center;
    overflow-wrap: anywhere;
  }
  .muted {
    color: var(--fg-muted);
  }
</style>

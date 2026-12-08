<script lang="ts">
  import type { Element, SeqContainer } from '@puml/core-model';
  import type { AppState } from '../lib/state.svelte';

  let { app }: { app: AppState } = $props();

  interface Row {
    id: string;
    label: string;
    depth: number;
    kind: string;
  }

  function seqLabel(e: Element): string {
    switch (e.kind) {
      case 'participant':
        return e.display;
      case 'message':
        return `${e.from} ${e.arrow} ${e.to}${e.label ? ' : ' + e.label : ''}`;
      case 'fragment':
        return `${e.keyword} ${e.cond}`.trim();
      case 'box':
        return `box ${e.title}`;
      case 'note':
        return 'note ' + ((e.stmt.text as string) ?? '');
      case 'divider':
        return '== ' + ((e.stmt.text as string) ?? '') + ' ==';
      default:
        return e.kind;
    }
  }

  const rows = $derived.by<Row[]>(() => {
    const m = app.built.model;
    const out: Row[] = [];
    if (m.type === 'sequence') {
      for (const p of m.participants) out.push({ id: p.id, label: seqLabel(p), depth: 0, kind: 'participant' });
      const walk = (c: SeqContainer, d: number) => {
        for (const it of c.items) {
          if (it.kind === 'activation' || it.kind === 'return') continue;
          out.push({ id: it.id, label: seqLabel(it), depth: d, kind: it.kind });
          if (it.kind === 'fragment') for (const b of it.branches) walk(b, d + 1);
          if (it.kind === 'box') walk(it, d + 1);
        }
      };
      walk(m.root, 0);
    } else if (m.type === 'class') {
      const walk = (c: import('@puml/core-model').ClsContainer, d: number) => {
        for (const it of c.children) {
          if (it.kind === 'container') {
            out.push({ id: it.id, label: `${it.keyword} ${it.name}`, depth: d, kind: 'container' });
            walk(it, d + 1);
          } else if (it.kind === 'classifier')
            out.push({ id: it.id, label: `${it.keyword} ${it.display}`, depth: d, kind: 'classifier' });
          else if (it.kind === 'relation')
            out.push({ id: it.id, label: `${it.from} → ${it.to}`, depth: d, kind: 'relation' });
        }
      };
      walk(m.root, 0);
    }
    return out;
  });

  function pick(r: Row, ev: MouseEvent) {
    app.selection = ev.ctrlKey || ev.metaKey || ev.shiftKey ? [...new Set([...app.selection, r.id])] : [r.id];
    const m = app.built.model;
    if (m.type !== 'other') {
      const e = m.byId.get(r.id);
      if (e) app.reveal(e.firstLine + 1);
    }
  }
</script>

<div class="outline" data-testid="outline">
  {#if rows.length === 0}
    <p class="muted">{app.t('out.empty')}</p>
  {/if}
  <ul role="listbox" aria-multiselectable="true" aria-label={app.t('panel.outline')}>
    {#each rows as r (r.id)}
      <li role="option" aria-selected={app.selection.includes(r.id)}>
        <button
          class:sel={app.selection.includes(r.id)}
          style:padding-left="{8 + r.depth * 14}px"
          onclick={(e) => pick(r, e)}
        >
          <span class="k">{r.kind}</span>
          {r.label}
        </button>
      </li>
    {/each}
  </ul>
</div>

<style>
  .outline {
    overflow: auto;
    height: 100%;
    padding: 4px 0;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  button {
    display: block;
    width: 100%;
    text-align: left;
    background: none;
    border: 0;
    padding: 3px 8px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  button:hover {
    background: var(--bg-hover);
  }
  button.sel {
    background: var(--accent-soft);
  }
  .k {
    color: var(--fg-muted);
    font-size: 10px;
    margin-right: 4px;
    text-transform: uppercase;
  }
  .muted {
    color: var(--fg-muted);
    padding: 8px;
  }
</style>

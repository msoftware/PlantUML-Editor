<script lang="ts">
  import { tick, onMount } from 'svelte';
  import { buildMapping, type Rect } from '@puml/mapping';
  import type { AppState } from '../lib/state.svelte';
  import { edgeEndpoints, hitTest, normRect, rubberBand, type Pt } from '../lib/hit';
  import { MODULES } from '@puml/ui';
  import { cycleSelection, moveSelectionByKey, startInlineEdit, startMemberEdit } from '../lib/actions';

  let { app }: { app: AppState } = $props();

  let viewport: HTMLDivElement;
  let stage = $state<HTMLDivElement>();
  let svgSize = $state({ w: 0, h: 0 });
  let panning: { x: number; y: number; sl: number; st: number } | null = null;
  let space = $state(false);
  let band = $state<Rect | null>(null);
  let bandStart: Pt | null = null;

  // SVG in die Stage setzen und Zuordnung berechnen. Die Zuordnung braucht ein eingehängtes DOM (getBBox).
  $effect(() => {
    const svg = app.svg;
    const rev = app.svgRev;
    const built = app.built;
    const editable = app.type !== 'other';
    void svg;
    tick().then(() => {
      const el = stage?.querySelector('svg');
      if (!el) {
        svgSize = { w: 0, h: 0 };
        app.mapping = null;
        return;
      }
      const vb = el.viewBox.baseVal;
      svgSize = {
        w: vb?.width || parseFloat(el.getAttribute('width') ?? '0'),
        h: vb?.height || parseFloat(el.getAttribute('height') ?? '0'),
      };
      el.removeAttribute('width');
      el.removeAttribute('height');
      el.style.width = svgSize.w + 'px';
      el.style.height = svgSize.h + 'px';
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', 'Diagramm');
      if (editable && rev === app.rev) {
        try {
          app.mapping = buildMapping(el, built);
        } catch (e) {
          console.error('Zuordnung fehlgeschlagen', e);
          app.mapping = null;
        }
      } else if (!editable) {
        app.mapping = null;
      }
      if (app.fitRequest !== lastFit) fit();
    });
  });

  $effect(() => {
    app.ix.stage = stage ?? null;
    app.ix.getZoom = () => app.zoom;
  });

  let lastFit = 0;
  $effect(() => {
    if (app.fitRequest !== lastFit && svgSize.w) fit();
  });

  function fit() {
    lastFit = app.fitRequest;
    if (!viewport || !svgSize.w) return;
    const z = Math.min((viewport.clientWidth - 32) / svgSize.w, (viewport.clientHeight - 32) / svgSize.h);
    setZoom(Math.min(Math.max(z, 0.1), 2));
    viewport.scrollTo(0, 0);
  }

  function setZoom(z: number, anchor?: Pt) {
    const nz = Math.min(8, Math.max(0.1, z));
    if (anchor && viewport) {
      const r = viewport.getBoundingClientRect();
      const px = anchor.x - r.left + viewport.scrollLeft;
      const py = anchor.y - r.top + viewport.scrollTop;
      const k = nz / app.zoom;
      app.zoom = nz;
      tick().then(() => {
        viewport.scrollLeft = px * k - (anchor.x - r.left);
        viewport.scrollTop = py * k - (anchor.y - r.top);
      });
    } else app.zoom = nz;
  }

  /** Bildschirmposition → SVG-Koordinaten. */
  function toSvg(ev: { clientX: number; clientY: number }): Pt {
    const r = stage!.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / app.zoom, y: (ev.clientY - r.top) / app.zoom };
  }

  function onWheel(ev: WheelEvent) {
    if (!(ev.ctrlKey || ev.metaKey)) return;
    ev.preventDefault();
    setZoom(app.zoom * Math.exp(-ev.deltaY * 0.0015), { x: ev.clientX, y: ev.clientY });
  }

  function onViewportKey(ev: KeyboardEvent) {
    if (ev.key === 'Tab' && app.mapping) {
      ev.preventDefault();
      cycleSelection(app, ev.shiftKey ? -1 : 1);
    } else if (ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) {
      ev.preventDefault();
      moveSelectionByKey(app, ev.key === 'ArrowUp' ? -1 : 1);
    }
  }

  function onKeyDown(ev: KeyboardEvent) {
    // Leertaste = Verschieben der Ansicht – aber nie, während in einem Eingabefeld/Editor getippt wird
    const typing = (ev.target as HTMLElement | null)?.closest?.(
      '.cm-editor, input, textarea, select, button, [contenteditable]',
    );
    if (ev.code === 'Space' && !typing) {
      space = true;
      ev.preventDefault();
    }
  }
  const onKeyUp = (ev: KeyboardEvent) => {
    if (ev.code === 'Space') space = false;
  };

  function onPointerDown(ev: PointerEvent) {
    if (ev.button === 1 || (ev.button === 0 && space)) {
      panning = { x: ev.clientX, y: ev.clientY, sl: viewport.scrollLeft, st: viewport.scrollTop };
      viewport.setPointerCapture(ev.pointerId);
      ev.preventDefault();
      return;
    }
    if (ev.button !== 0 || !app.mapping || app.stale) return;
    const p = toSvg(ev);
    if (app.inlineEdit) app.inlineEdit = null;
    if (app.menu) app.menu = null;
    if (!(ev.shiftKey || ev.ctrlKey || ev.metaKey) && app.ix.down(ev, p)) {
      viewport.setPointerCapture(ev.pointerId);
      return;
    }
    const hit = hitTest(app.mapping, p);
    if (hit) {
      if (ev.shiftKey || ev.ctrlKey || ev.metaKey) {
        app.selection = app.selection.includes(hit.id)
          ? app.selection.filter((x) => x !== hit.id)
          : [...app.selection, hit.id];
      } else if (!app.selection.includes(hit.id)) app.selection = [hit.id];
    } else {
      bandStart = p;
      band = { x: p.x, y: p.y, w: 0, h: 0 };
      viewport.setPointerCapture(ev.pointerId);
      if (!(ev.shiftKey || ev.ctrlKey || ev.metaKey)) app.selection = [];
    }
  }

  function onPointerMove(ev: PointerEvent) {
    if (panning) {
      viewport.scrollLeft = panning.sl - (ev.clientX - panning.x);
      viewport.scrollTop = panning.st - (ev.clientY - panning.y);
      return;
    }
    if (app.ix.gesture) {
      app.ix.move(ev);
      return;
    }
    if (bandStart) {
      band = normRect(bandStart, toSvg(ev));
      return;
    }
    if (!app.mapping) return;
    const h = hitTest(app.mapping, toSvg(ev));
    app.hover = h?.id ?? null;
  }

  function onPointerUp(ev: PointerEvent) {
    if (panning) {
      panning = null;
      return;
    }
    if (app.ix.gesture) {
      app.ix.up(ev);
      return;
    }
    if (bandStart && band && app.mapping) {
      if (band.w > 3 || band.h > 3) {
        const ids = rubberBand(app.mapping, band).map((i) => i.id);
        app.selection = ev.shiftKey || ev.ctrlKey ? [...new Set([...app.selection, ...ids])] : ids;
      }
    }
    bandStart = null;
    band = null;
  }

  function onDblClick(ev: MouseEvent) {
    if (!app.mapping || !app.interactive) {
      if (app.mapping) reveal(ev);
      return;
    }
    const p = toSvg(ev);
    // Klassendiagramm: Doppelklick auf eine Mitgliedszeile bearbeitet das Mitglied, auf freie Fläche der Klasse fügt eines hinzu
    if (app.type === 'class') {
      const mb = app.mapping.members.find(
        (b) => b.rect && p.x >= b.rect.x && p.x <= b.rect.x + b.rect.w && p.y >= b.rect.y && p.y <= b.rect.y + b.rect.h,
      );
      if (mb) {
        startMemberEdit(app, mb.classId, mb.line);
        return;
      }
    }
    const hit = hitTest(app.mapping, p);
    if (hit) {
      app.selection = [hit.id];
      startInlineEdit(app, hit.id);
    }
  }

  function reveal(ev: MouseEvent) {
    const hit = app.mapping && hitTest(app.mapping, toSvg(ev));
    if (hit) app.reveal(lineOfElement(hit.id));
  }

  function onContextMenu(ev: MouseEvent) {
    ev.preventDefault();
    if (!app.mapping || !app.interactive) return;
    const hit = hitTest(app.mapping, toSvg(ev));
    if (hit && !app.selection.includes(hit.id)) app.selection = [hit.id];
    if (!hit) app.selection = [];
    const mod = MODULES[app.type as 'sequence' | 'class'];
    app.menu = {
      x: Math.min(ev.clientX, window.innerWidth - 240),
      y: Math.min(ev.clientY, window.innerHeight - 300),
      items: mod.menu(app.built, app.selection),
    };
  }

  /** Links im Diagramm: nur nach Bestätigung öffnen (SC-05). */
  function onClick(ev: MouseEvent) {
    // CV-11: Klick auf ein Konstrukt, das nur im Text bearbeitbar ist (opaker Block)
    const src = (ev.target as Element).closest?.('[data-source-line]');
    if (src && app.mapping && !hitTest(app.mapping, toSvg(ev))) {
      const line = Number(src.getAttribute('data-source-line')) + app.mapping.lineOffset;
      const opaque = app.built.diagram?.stmts.some(
        (st) => st.kind === 'opaque' && line >= st.firstLine && line <= st.lastLine,
      );
      if (opaque) {
        app.toast(app.t('cv.opaqueHint'));
        app.reveal(line + 1);
        return;
      }
    }
    const a = (ev.target as Element).closest?.('a');
    if (!a) return;
    ev.preventDefault();
    const href = a.getAttribute('href') ?? a.getAttribute('xlink:href');
    if (href && /^(https?:|mailto:)/i.test(href)) app.dialog = { name: 'link', data: href };
  }

  function lineOfElement(id: string): number {
    const m = app.built.model;
    if (m.type === 'other') return 1;
    const e = m.byId.get(id);
    return e && 'firstLine' in e ? e.firstLine + 1 : 1;
  }

  const selRects = $derived.by(() => {
    const out: { id: string; r: Rect }[] = [];
    const m = app.mapping;
    if (!m) return out;
    for (const id of app.selection) {
      const it = m.items.get(id);
      if (it?.rect) out.push({ id, r: it.rect });
    }
    return out;
  });
  const handles = $derived.by(() => {
    const out: { x: number; y: number; kind: 'end' | 'connect' }[] = [];
    const m = app.mapping;
    if (!m || app.selection.length !== 1 || !app.editable) return out;
    const it = m.items.get(app.selection[0]);
    if (!it) return out;
    if (it.kind === 'message' || it.kind === 'relation') {
      const ep = edgeEndpoints(it);
      if (ep) out.push({ ...ep.a, kind: 'end' }, { ...ep.b, kind: 'end' });
    } else if (it.kind === 'classifier' && it.rect) {
      out.push({ x: it.rect.x + it.rect.w + 10, y: it.rect.y + it.rect.h / 2, kind: 'connect' });
    }
    return out;
  });
  // Inline-Bearbeitung nach dem Anlegen eines Elements öffnen, sobald Grafik und Zuordnung aktuell sind
  $effect(() => {
    const id = app.pendingEdit;
    if (!id || !app.mapping || app.stale || !app.mapping.items.has(id)) return;
    app.pendingEdit = null;
    startInlineEdit(app, id);
  });

  // SY-31: Das Element, in dem der Textcursor steht, wird in der Grafik hervorgehoben
  const cursorRect = $derived.by(() => {
    const id = app.cursorId;
    if (!id || app.selection.includes(id)) return null;
    return app.mapping?.items.get(id)?.rect ?? null;
  });
  const hoverRect = $derived(
    app.hover && !app.selection.includes(app.hover) ? (app.mapping?.items.get(app.hover)?.rect ?? null) : null,
  );

  onMount(() => {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events, a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="viewport"
  tabindex="0"
  onkeydown={onViewportKey}
  aria-label="Zeichenfläche"
  role="application"
  class:pan={space}
  bind:this={viewport}
  onwheel={onWheel}
  onpointerdown={onPointerDown}
  onpointermove={onPointerMove}
  onpointerup={onPointerUp}
  onpointerleave={() => (app.hover = null)}
  ondblclick={onDblClick}
  oncontextmenu={onContextMenu}
  onclick={onClick}
  data-testid="canvas"
>
  {#if app.svg}
    <div class="pad" style:width="{svgSize.w * app.zoom + 48}px" style:height="{svgSize.h * app.zoom + 48}px">
      <div
        class="stage"
        bind:this={stage}
        style:transform="scale({app.zoom})"
        style:width="{svgSize.w}px"
        style:height="{svgSize.h}px"
        class:stale={app.stale}
      >
        {@html app.svg}
        {#if app.mapping}
          <svg
            class="overlay"
            viewBox="0 0 {svgSize.w} {svgSize.h}"
            width={svgSize.w}
            height={svgSize.h}
            aria-hidden="true"
          >
            {#if hoverRect}
              <rect
                class="hov"
                x={hoverRect.x - 2}
                y={hoverRect.y - 2}
                width={hoverRect.w + 4}
                height={hoverRect.h + 4}
              />
            {/if}
            {#if cursorRect}
              <rect
                class="cur"
                x={cursorRect.x - 2}
                y={cursorRect.y - 2}
                width={cursorRect.w + 4}
                height={cursorRect.h + 4}
              />
            {/if}
            {#each selRects as s (s.id)}
              <rect class="sel" x={s.r.x - 3} y={s.r.y - 3} width={s.r.w + 6} height={s.r.h + 6} data-id={s.id} />
            {/each}
            {#each handles as h, i (i)}
              <circle
                class={h.kind === 'end' ? 'handle' : 'handle connect'}
                cx={h.x}
                cy={h.y}
                r={h.kind === 'end' ? 5 : 6}
              />
            {/each}
            {#each app.ix.indicators as ind, i (i)}
              {#if ind.kind === 'vline'}
                <line class="ind" x1={ind.x} x2={ind.x} y1={ind.y1} y2={ind.y2} />
              {:else if ind.kind === 'hline'}
                <line class="ind" x1={ind.x1} x2={ind.x2} y1={ind.y} y2={ind.y} />
              {:else if ind.kind === 'rect'}
                <rect class="ind-rect" class:bad={!ind.ok} x={ind.r.x} y={ind.r.y} width={ind.r.w} height={ind.r.h} />
              {:else}
                <line
                  class="ind"
                  class:bad={!ind.ok}
                  x1={ind.a.x}
                  y1={ind.a.y}
                  x2={ind.b.x}
                  y2={ind.b.y}
                  marker-end="none"
                />
                <circle class="ind-dot" cx={ind.b.x} cy={ind.b.y} r="4" />
              {/if}
            {/each}
            {#if band}
              <rect class="band" x={band.x} y={band.y} width={band.w} height={band.h} />
            {/if}
          </svg>
        {/if}
      </div>
    </div>
  {:else}
    <p class="empty">{app.t('cv.empty')}</p>
  {/if}
</div>

<style>
  .viewport {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: auto;
    background: var(--bg-canvas);
    background-image: radial-gradient(var(--border) 1px, transparent 1px);
    background-size: 20px 20px;
    user-select: none;
    touch-action: none;
  }
  .viewport.pan {
    cursor: grab;
  }
  .pad {
    padding: 24px;
    box-sizing: content-box;
  }
  .stage {
    transform-origin: 0 0;
    position: relative;
    background: #fff;
    box-shadow: var(--shadow);
  }
  .stage.stale :global(svg:not(.overlay)) {
    opacity: 0.55;
  }
  .stage :global(svg:not(.overlay)) {
    display: block;
  }
  .overlay {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: none;
    overflow: visible;
  }
  .overlay .sel {
    fill: var(--accent-soft);
    stroke: var(--sel);
    stroke-width: 1.5;
    rx: 3;
  }
  .overlay .cur {
    fill: none;
    stroke: var(--sel);
    stroke-opacity: 0.55;
    stroke-width: 1.5;
    rx: 3;
  }
  .overlay .hov {
    fill: none;
    stroke: var(--hover);
    stroke-width: 1.5;
    stroke-dasharray: 4 3;
    rx: 3;
  }
  .overlay .handle {
    fill: var(--bg-panel);
    stroke: var(--sel);
    stroke-width: 2;
  }
  .overlay .handle.connect {
    fill: var(--sel);
  }
  .overlay .ind {
    stroke: var(--sel);
    stroke-width: 2.5;
    stroke-linecap: round;
  }
  .overlay .ind.bad,
  .overlay .ind-rect.bad {
    stroke: var(--danger);
  }
  .overlay .ind-rect {
    fill: var(--accent-soft);
    stroke: var(--sel);
    stroke-width: 2;
    stroke-dasharray: 6 4;
  }
  .overlay .ind-dot {
    fill: var(--sel);
  }
  .overlay .band {
    fill: var(--accent-soft);
    stroke: var(--sel);
    stroke-dasharray: 3 2;
  }
  .empty {
    padding: 2rem;
    color: var(--fg-muted);
  }
</style>

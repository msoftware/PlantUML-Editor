// Läuft im versteckten iframe: nimmt Quelltext per postMessage an und liefert SVG zurück.
import { renderToString } from './plantuml.js';

window.addEventListener('message', (ev) => {
  if (ev.source !== window.parent || ev.origin !== location.origin) return;
  const { id, lines, dark } = ev.data || {};
  if (typeof id !== 'number' || !Array.isArray(lines)) return;
  try {
    renderToString(
      lines,
      (svg) => window.parent.postMessage({ id, svg }, location.origin),
      (error) => window.parent.postMessage({ id, error: String(error) }, location.origin),
      { dark: !!dark },
    );
  } catch (e) {
    window.parent.postMessage({ id, error: String(e) }, location.origin);
  }
});
window.parent.postMessage({ ready: true }, location.origin);

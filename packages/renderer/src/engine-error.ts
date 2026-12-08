import type { RenderError } from './types';

/**
 * Die Engine meldet Fehler nicht über onError, sondern liefert ein Fehler-SVG
 * ("[From textarea (line N)]" + Meldung). Erkennt das und liest Zeile und Text aus.
 */
export function parseEngineError(svg: string): RenderError | undefined {
  const texts = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => decodeEntities(m[1]));
  const idx = texts.findIndex((t) => /^\[From (?:textarea|string|file)[^\]]*\(line (\d+)\)/.test(t.trim()));
  if (idx < 0) return undefined;
  const lineNo = Number(/\(line (\d+)\)/.exec(texts[idx])![1]);
  const rest = texts
    .slice(idx + 1)
    .map((t) => t.trim())
    .filter(Boolean);
  const message = rest[rest.length - 1] ?? 'Fehler';
  // Die Meldung steht in der letzten Textzeile, z. B. „Syntax Error? (Assumed diagram type: sequence)“
  return { message: message.replace(/\s+/g, ' '), line: Math.max(0, lineNo - 1) };
}

function decodeEntities(s: string): string {
  return s
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

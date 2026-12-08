export interface RenderError {
  message: string;
  /** 0-basierte Zeile innerhalb der gerenderten Zeilen (Diagramm ab @startuml), falls bekannt. */
  line?: number;
}

export interface RenderResult {
  /** SVG-Text (bereinigt). Bei Fehlern das Fehler-SVG der Engine bzw. leer. */
  svg: string;
  /** Nur gesetzt, wenn die Engine einen Fehler gemeldet hat. */
  error?: RenderError;
  ms: number;
}

export interface RenderOptions {
  dark?: boolean;
}

export interface Renderer {
  readonly kind: 'local' | 'remote';
  render(lines: string[], opts?: RenderOptions): Promise<{ svg: string; error?: RenderError }>;
  dispose(): void;
}

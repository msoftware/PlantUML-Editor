/** Absolute Zeichenbereich im Quelltext: [from, to). */
export interface Span {
  from: number;
  to: number;
}

export interface Line {
  /** 0-basierte Zeilennummer im gesamten Dokument. */
  no: number;
  /** Beginn der Zeile. */
  from: number;
  /** Ende des Zeileninhalts (ohne Zeilenende). */
  to: number;
  /** Beginn der nächsten Zeile (inklusive Zeilenende). */
  next: number;
  eol: '' | '\n' | '\r\n' | '\r';
  text: string;
}

export type TokenKind = 'ws' | 'comment' | 'string' | 'word' | 'sym';
export interface Token extends Span {
  kind: TokenKind;
}

export type DiagramType = 'sequence' | 'class' | 'other';

export interface StmtBase {
  kind: string;
  /** Erste und letzte Zeile (0-basiert, Dokument-global). */
  firstLine: number;
  lastLine: number;
  /** Fehlerhinweis, falls die Anweisung syntaktisch offensichtlich kaputt ist. */
  error?: string;
}

export interface Diagram {
  /** Zeile mit `@startuml` (oder anderem @start…). */
  startLine: number;
  /** Zeile mit `@enduml`; -1 wenn nicht vorhanden. */
  endLine: number;
  startKeyword: string;
  type: DiagramType;
  /** Anweisungen zwischen start und end, in Quelltextreihenfolge. */
  stmts: Stmt[];
}

/** Gemeinsame Basis; diagrammtypspezifische Anweisungen erweitern sie. */
export type Stmt = StmtBase & { [key: string]: unknown };

export interface CstDocument {
  text: string;
  bom: boolean;
  lines: Line[];
  /** Vorherrschendes Zeilenende. */
  eol: '\n' | '\r\n';
  /** Diagramme innerhalb der Datei. */
  diagrams: Diagram[];
  /** Tokens je Zeile (verlustfrei: Konkatenation == Zeilentext). */
  tokens: Token[][];
}

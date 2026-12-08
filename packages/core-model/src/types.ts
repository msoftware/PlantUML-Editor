import type { CstDocument, Diagram, Stmt } from '@puml/core-parser';

export interface ModelError {
  line: number;
  message: string;
}

/** Gemeinsame Felder aller Modellelemente. */
export interface ElementBase {
  /** Stabile ID (siehe SY-21). */
  id: string;
  kind: string;
  firstLine: number;
  lastLine: number;
  /** Nur im Text bearbeitbar (opak, fehlerhaft oder durch Makro entstanden). */
  readonly?: boolean;
}

// ---------- Sequenz ----------
export interface SeqParticipant extends ElementBase {
  kind: 'participant';
  name: string;
  display: string;
  keyword: string;
  /** Deklarationsanweisung; undefined bei implizit erzeugten Teilnehmern. */
  decl?: Stmt;
  /** Zeile der ersten Verwendung bzw. Deklaration. */
  firstUse: number;
  declared: boolean;
  stereotype?: string;
  color?: string;
  order?: number;
}
export interface SeqMessage extends ElementBase {
  kind: 'message';
  stmt: Stmt;
  from: string;
  to: string;
  arrow: string;
  label: string;
  parent: SeqContainer;
}
export interface SeqLeaf extends ElementBase {
  kind: 'note' | 'ref' | 'divider' | 'delay' | 'space' | 'activation' | 'return';
  stmt: Stmt;
  parent: SeqContainer;
}
export interface SeqBranch {
  kind: 'branch';
  keyword: string; // alt | else | and | loop ...
  cond: string;
  line: number;
  stmt: Stmt;
  items: SeqItem[];
}
export interface SeqFragment extends ElementBase {
  kind: 'fragment';
  keyword: string;
  cond: string;
  branches: SeqBranch[];
  endLine: number;
  parent: SeqContainer;
}
export interface SeqBox extends ElementBase {
  kind: 'box';
  title: string;
  items: SeqItem[];
  parent: SeqContainer;
}
export type SeqItem = SeqMessage | SeqLeaf | SeqFragment | SeqBox;
export type SeqContainer = SeqRoot | SeqBranch | SeqBox;
export interface SeqRoot {
  kind: 'root';
  items: SeqItem[];
}
export interface SequenceModel {
  type: 'sequence';
  participants: SeqParticipant[];
  root: SeqRoot;
  /** Alle Elemente nach ID. */
  byId: Map<string, Element>;
  /** Elemente in Quelltextreihenfolge. */
  flat: Element[];
}

// ---------- Klasse ----------
export interface ClsMember {
  line: number;
  text: string;
  kind: string;
}
export interface ClsClassifier extends ElementBase {
  kind: 'classifier';
  name: string;
  qualified: string;
  display: string;
  keyword: string;
  stmt?: Stmt;
  declared: boolean;
  members: ClsMember[];
  hasBody: boolean;
  stereotype?: string;
  parent: ClsContainer;
}
export interface ClsRelation extends ElementBase {
  kind: 'relation';
  stmt: Stmt;
  from: string;
  to: string;
  /** Aufgelöste Endpunkte (wie die Engine: erst qualifiziert, dann eindeutiger Kurzname). */
  fromClass?: ClsClassifier;
  toClass?: ClsClassifier;
  parent: ClsContainer;
}
export interface ClsNote extends ElementBase {
  kind: 'cnote';
  stmt: Stmt;
  targetClass?: ClsClassifier;
  parent: ClsContainer;
}
export interface ClsContainer extends ElementBase {
  kind: 'container';
  keyword: string;
  name: string;
  qualified: string;
  stmt?: Stmt;
  endLine: number;
  children: ClsItem[];
  parent?: ClsContainer;
}
export type ClsItem = ClsClassifier | ClsRelation | ClsNote | ClsContainer;
export interface ClassModel {
  type: 'class';
  root: ClsContainer;
  classifiers: ClsClassifier[];
  relations: ClsRelation[];
  byId: Map<string, Element>;
  flat: Element[];
}

export type Element = SeqParticipant | SeqItem | ClsItem;

export interface OtherModel {
  type: 'other';
}
export type DiagramModel = SequenceModel | ClassModel | OtherModel;

export interface BuiltModel {
  doc: CstDocument;
  diagram: Diagram;
  diagramIndex: number;
  model: DiagramModel;
  errors: ModelError[];
}

import type { BuiltModel } from '@puml/core-model';
import type { Command } from '@puml/core-edit';
import type { SvgMapping } from '@puml/mapping';

/** Was beim Ablegen eines Palettenelements passieren soll. */
export type PaletteAction =
  | { kind: 'seq-participant'; keyword: string }
  | { kind: 'seq-message'; arrow: string }
  | { kind: 'seq-fragment'; keyword: string }
  | { kind: 'seq-note'; position: 'left' | 'right' | 'over' }
  | { kind: 'seq-divider' }
  | { kind: 'seq-ref' }
  | { kind: 'seq-simple'; text: string }
  | { kind: 'cls-classifier'; keyword: string }
  | { kind: 'cls-container'; keyword: string }
  | { kind: 'cls-relation'; arrow: string }
  | { kind: 'cls-note' };

export interface PaletteItem {
  id: string;
  group: string;
  /** i18n-Schlüssel der Beschriftung. */
  label: string;
  /** Erzeugter Quelltext, als Tooltip (PL-02). */
  source: string;
  /** Kleines SVG-Symbol in PlantUML-Optik (PL-02). */
  icon: string;
  action: PaletteAction;
}

export interface PaletteGroup {
  id: string;
  label: string;
  items: PaletteItem[];
}

export type FieldType = 'text' | 'textarea' | 'select' | 'color' | 'checkbox';

export interface PropertyField {
  key: string;
  label: string;
  type: FieldType;
  value: string | boolean;
  options?: { value: string; label: string }[];
  /** Bei Mehrfachauswahl unterschiedliche Werte (PR-03). */
  mixed?: boolean;
  placeholder?: string;
  /** Erzeugt den Befehl für einen neuen Wert. */
  apply: (value: string | boolean) => Command | Command[];
}

export interface MenuItem {
  label: string;
  action: string;
  arg?: unknown;
  disabled?: boolean;
  separator?: boolean;
}

export interface DiagramTypeModule {
  type: 'sequence' | 'class';
  palette(): PaletteGroup[];
  propertyFields(built: BuiltModel, selection: string[]): PropertyField[];
  diagramFields(built: BuiltModel): PropertyField[];
  menu(built: BuiltModel, selection: string[]): MenuItem[];
}

export interface DropContext {
  built: BuiltModel;
  mapping: SvgMapping;
  /** Punkt in SVG-Koordinaten. */
  x: number;
  y: number;
  selection: string[];
}

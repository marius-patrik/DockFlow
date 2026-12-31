import type { Artboard, LayerDef, VectorNode } from './model';

export type A11yLocale = 'en' | 'cs' | 'sk';

export type A11yRole =
  'document' | 'artboard' | 'layer' | 'img' | 'group' | 'text' | 'link' | 'presentation';

export interface A11yTreeNode {
  id: string;
  role: A11yRole;
  name: string;
  kind: string;
  hidden: boolean;
  locked: boolean;
  decorative: boolean;
  children: A11yTreeNode[];
}

export interface NavStop {
  id: string;
  name: string;
  kind: string;
  layerId: string | null;
  depth: number;
  position: number;
  total: number;
}

export interface DocShape {
  name?: string;
  artboards?: Artboard[];
  layers?: LayerDef[];
  nodes?: VectorNode[];
}

export const STRINGS: Record<A11yLocale, Record<string, string>> = {
  en: {
    selected: '{name}, {kind}, selected, {position} of {total}',
    tool: '{label} tool',
    colour: '{label} {value}',
    transform: '{name} at {x}, {y}, {width} by {height} points',
    artboard: 'Artboard {name}',
    layer: 'Layer {name}',
    error: 'Error: {message}',
    warning: 'Warning: {message}',
    info: '{message}',
    comment: 'Comment {position} of {total}, {state}: {text}',
    resolved: 'resolved',
    unresolved: 'unresolved',
    boundary: 'No more objects',
    anchor: 'Anchor {position} of {total} at {x}, {y}',
  },
  cs: {
    selected: '{name}, {kind}, vybráno, {position} z {total}',
    tool: 'Nástroj {label}',
    colour: '{label} {value}',
    transform: '{name} na {x}, {y}, {width} krát {height} bodů',
    artboard: 'Kreslicí plátno {name}',
    layer: 'Vrstva {name}',
    error: 'Chyba: {message}',
    warning: 'Varování: {message}',
    info: '{message}',
    comment: 'Komentář {position} z {total}, {state}: {text}',
    resolved: 'vyřešeno',
    unresolved: 'nevyřešeno',
    boundary: 'Žádné další objekty',
    anchor: 'Kotva {position} z {total} na {x}, {y}',
  },
  sk: {
    selected: '{name}, {kind}, vybrané, {position} z {total}',
    tool: 'Nástroj {label}',
    colour: '{label} {value}',
    transform: '{name} na {x}, {y}, {width} krát {height} bodov',
    artboard: 'Kresliace plátno {name}',
    layer: 'Vrstva {name}',
    error: 'Chyba: {message}',
    warning: 'Varovanie: {message}',
    info: '{message}',
    comment: 'Komentár {position} z {total}, {state}: {text}',
    resolved: 'vyriešené',
    unresolved: 'nevyriešené',
    boundary: 'Žiadne ďalšie objekty',
    anchor: 'Kotva {position} z {total} na {x}, {y}',
  },
};

export type AnnouncementEvent =
  | { type: 'selection'; name: string; kind: string; position: number; total: number }
  | { type: 'tool'; label: string }
  | { type: 'colour'; label: string; value: string }
  | { type: 'transform'; name: string; x: number; y: number; width: number; height: number }
  | { type: 'artboard'; name: string }
  | { type: 'layer'; name: string }
  | { type: 'message'; severity: 'error' | 'warning' | 'info'; message: string }
  | { type: 'comment'; position: number; total: number; resolved: boolean; text: string }
  | { type: 'boundary' }
  | { type: 'anchor'; position: number; total: number; x: number; y: number };

export interface AltFinding {
  id: string;
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface ContrastPreset {
  id: string;
  label: string;
  guide: string;
  selection: string;
  anchor: string;
  onLight: number | null;
  onDark: number | null;
  passes: boolean;
}

export const PRESET_DEFS = [
  {
    id: 'high-contrast',
    label: 'High contrast',
    guide: '#0000ff',
    selection: '#ff0000',
    anchor: '#000000',
  },
  {
    id: 'protanopia',
    label: 'Protanopia safe',
    guide: '#0072b2',
    selection: '#e69f00',
    anchor: '#000000',
  },
  {
    id: 'deuteranopia',
    label: 'Deuteranopia safe',
    guide: '#0072b2',
    selection: '#f0e442',
    anchor: '#000000',
  },
  {
    id: 'tritanopia',
    label: 'Tritanopia safe',
    guide: '#009e73',
    selection: '#cc79a7',
    anchor: '#000000',
  },
  {
    id: 'monochrome',
    label: 'Monochrome',
    guide: '#000000',
    selection: '#595959',
    anchor: '#ffffff',
  },
];

export interface CommentPin {
  id: string;
  text: string;
  resolved: boolean;
  x: number;
  y: number;
}

export const ACCESSIBILITY_CATALOGUE = [
  { id: 'keyboard-navigation', label: 'Keyboard object navigation (Tab order)' },
  { id: 'accessibility-tree', label: 'Accessibility tree mirroring layers' },
  { id: 'announcements', label: 'Screen-reader announcements EN/CS/SK' },
  { id: 'alt-audit', label: 'Alt-text audit' },
  { id: 'contrast-presets', label: 'High-contrast / colour-vision presets' },
  { id: 'keyboard-path-editing', label: 'Keyboard-only anchor/handle editing' },
  { id: 'comment-pins', label: 'Comment pins keyboard list' },
] as const;

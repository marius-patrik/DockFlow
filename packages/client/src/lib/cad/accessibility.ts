import type { CadAccessibilityState } from '../cad-types';
import { formatCadCount } from './format-cad-count';
import { stateDescriptor } from './state-descriptor';

export { nextListIndex } from '../next-list-index';
export { typeaheadIndex } from '../typeahead-index';

export type CadLocale = 'en' | 'cs' | 'sk';

export const INTL_LOCALE: Record<CadLocale, string> = { en: 'en-GB', cs: 'cs-CZ', sk: 'sk-SK' };

export const DEFAULT_CAD_ACCESSIBILITY: CadAccessibilityState = {
  prefs: {
    announce: true,
    highContrastViewport: false,
    colourMap: 'viridis',
    motion: 'system',
    largeTargets: false,
    textScale: 1,
  },
  designAltText: '',
  componentAltText: {},
  renderAltText: {},
};

export type CadStateId =
  | 'fully-constrained'
  | 'under-constrained'
  | 'redundant'
  | 'conflicting'
  | 'error'
  | 'warning'
  | 'suppressed'
  | 'hidden'
  | 'driven'
  | 'ok';

export interface CadStateDescriptor {
  id: CadStateId;
  /** Lucide icon name the panel renders beside the state. */
  icon: string;
  /** Non-colour pattern cue (hatch/dash/outline) for canvas rendering. */
  pattern: 'solid' | 'dashed' | 'hatched' | 'outline' | 'cross';
  label: Record<CadLocale, string>;
}

export const CAD_STATE_DESCRIPTORS: CadStateDescriptor[] = [
  {
    id: 'fully-constrained',
    icon: 'Lock',
    pattern: 'solid',
    label: { en: 'Fully constrained', cs: 'Plně zavazbeno', sk: 'Plne zaväzbené' },
  },
  {
    id: 'under-constrained',
    icon: 'LockOpen',
    pattern: 'dashed',
    label: { en: 'Under-constrained', cs: 'Nedostatečně zavazbeno', sk: 'Nedostatočne zaväzbené' },
  },
  {
    id: 'redundant',
    icon: 'Copy',
    pattern: 'hatched',
    label: { en: 'Redundant constraint', cs: 'Redundantní vazba', sk: 'Redundantná väzba' },
  },
  {
    id: 'conflicting',
    icon: 'TriangleAlert',
    pattern: 'cross',
    label: { en: 'Conflicting constraint', cs: 'Konfliktní vazba', sk: 'Konfliktná väzba' },
  },
  {
    id: 'error',
    icon: 'CircleX',
    pattern: 'cross',
    label: { en: 'Error', cs: 'Chyba', sk: 'Chyba' },
  },
  {
    id: 'warning',
    icon: 'TriangleAlert',
    pattern: 'hatched',
    label: { en: 'Warning', cs: 'Varování', sk: 'Varovanie' },
  },
  {
    id: 'suppressed',
    icon: 'Ban',
    pattern: 'outline',
    label: { en: 'Suppressed', cs: 'Potlačeno', sk: 'Potlačené' },
  },
  {
    id: 'hidden',
    icon: 'EyeOff',
    pattern: 'dashed',
    label: { en: 'Hidden', cs: 'Skryto', sk: 'Skryté' },
  },
  {
    id: 'driven',
    icon: 'Parentheses',
    pattern: 'outline',
    label: { en: 'Driven dimension', cs: 'Řízená kóta', sk: 'Riadená kóta' },
  },
  {
    id: 'ok',
    icon: 'CircleCheck',
    pattern: 'solid',
    label: { en: 'OK', cs: 'V pořádku', sk: 'V poriadku' },
  },
];

/**
 * Sequential maps for simulation/draft/thickness colouring. Viridis and
 * cividis are perceptually uniform and stay ordered under deuteranopia,
 * protanopia and tritanopia; monochrome encodes value in luminance only.
 */
export const CAD_COLOUR_MAPS: Record<
  CadAccessibilityState['prefs']['colourMap'],
  { label: Record<CadLocale, string>; stops: string[] }
> = {
  viridis: {
    label: {
      en: 'Viridis (colour-blind safe)',
      cs: 'Viridis (bezpečná pro barvoslepost)',
      sk: 'Viridis (bezpečná pre farbosleposť)',
    },
    stops: ['#440154', '#414487', '#2A788E', '#22A884', '#7AD151', '#FDE725'],
  },
  cividis: {
    label: {
      en: 'Cividis (colour-blind safe)',
      cs: 'Cividis (bezpečná pro barvoslepost)',
      sk: 'Cividis (bezpečná pre farbosleposť)',
    },
    stops: ['#00224E', '#3B496C', '#666970', '#948E6C', '#C4B44A', '#FEE838'],
  },
  monochrome: {
    label: {
      en: 'Monochrome (luminance only)',
      cs: 'Monochrom (jen jas)',
      sk: 'Monochróm (len jas)',
    },
    stops: ['#0B1D33', '#14406E', '#1D5FA8', '#2E86DE', '#6FB3F2', '#E3F1FD'],
  },
};

export type CadCountNoun = 'body' | 'feature' | 'version' | 'component';

export const COUNT_FORMS: Record<CadCountNoun, Record<CadLocale, Record<string, string>>> = {
  body: {
    en: { one: 'body', other: 'bodies' },
    cs: { one: 'těleso', few: 'tělesa', other: 'těles' },
    sk: { one: 'teleso', few: 'telesá', other: 'telies' },
  },
  feature: {
    en: { one: 'feature', other: 'features' },
    cs: { one: 'prvek', few: 'prvky', other: 'prvků' },
    sk: { one: 'prvok', few: 'prvky', other: 'prvkov' },
  },
  version: {
    en: { one: 'version', other: 'versions' },
    cs: { one: 'verze', few: 'verze', other: 'verzí' },
    sk: { one: 'verzia', few: 'verzie', other: 'verzií' },
  },
  component: {
    en: { one: 'component', other: 'components' },
    cs: { one: 'komponenta', few: 'komponenty', other: 'komponent' },
    sk: { one: 'komponent', few: 'komponenty', other: 'komponentov' },
  },
};

export const HIGH_CONTRAST_VIEWPORT = {
  background: '#000000',
  edge: '#FFFFFF',
  face: '#666666',
  highlight: '#FFFF00',
  text: '#FFFFFF',
};

export interface ViewportContrastEntry {
  role: 'edge' | 'face' | 'highlight' | 'text';
  colour: string;
  ratio: number;
  /** WCAG non-text graphics threshold 3:1; text 4.5:1. */
  passes: boolean;
}

export type CadAnnouncementEvent =
  | { kind: 'feature-created'; name: string }
  | { kind: 'feature-deleted'; name: string }
  | { kind: 'feature-suppressed'; name: string; suppressed: boolean }
  | { kind: 'recompute-ok'; featureCount: number }
  | { kind: 'recompute-error'; message: string }
  | { kind: 'solver-state'; status: CadStateId; dof: number }
  | { kind: 'selection'; name: string };

export const ANNOUNCE_TEXT: Record<
  CadAnnouncementEvent['kind'],
  Record<CadLocale, (event: never) => string>
> = {
  'feature-created': {
    en: (e: { name: string }) => `Feature created: ${e.name}`,
    cs: (e: { name: string }) => `Prvek vytvořen: ${e.name}`,
    sk: (e: { name: string }) => `Prvok vytvorený: ${e.name}`,
  },
  'feature-deleted': {
    en: (e: { name: string }) => `Feature deleted: ${e.name}`,
    cs: (e: { name: string }) => `Prvek smazán: ${e.name}`,
    sk: (e: { name: string }) => `Prvok zmazaný: ${e.name}`,
  },
  'feature-suppressed': {
    en: (e: { name: string; suppressed: boolean }) =>
      e.suppressed ? `${e.name} suppressed` : `${e.name} unsuppressed`,
    cs: (e: { name: string; suppressed: boolean }) =>
      e.suppressed ? `${e.name} potlačeno` : `${e.name} obnoveno`,
    sk: (e: { name: string; suppressed: boolean }) =>
      e.suppressed ? `${e.name} potlačené` : `${e.name} obnovené`,
  },
  'recompute-ok': {
    en: (e: { featureCount: number }) =>
      `Recompute finished, ${formatCadCount(e.featureCount, 'feature', 'en')}`,
    cs: (e: { featureCount: number }) =>
      `Přepočet hotov, ${formatCadCount(e.featureCount, 'feature', 'cs')}`,
    sk: (e: { featureCount: number }) =>
      `Prepočet hotový, ${formatCadCount(e.featureCount, 'feature', 'sk')}`,
  },
  'recompute-error': {
    en: (e: { message: string }) => `Recompute failed: ${e.message}`,
    cs: (e: { message: string }) => `Přepočet selhal: ${e.message}`,
    sk: (e: { message: string }) => `Prepočet zlyhal: ${e.message}`,
  },
  'solver-state': {
    en: (e: { status: CadStateId; dof: number }) =>
      `Sketch ${stateDescriptor(e.status).label.en.toLowerCase()}, ${e.dof} degrees of freedom`,
    cs: (e: { status: CadStateId; dof: number }) =>
      `Skica: ${stateDescriptor(e.status).label.cs.toLowerCase()}, stupňů volnosti ${e.dof}`,
    sk: (e: { status: CadStateId; dof: number }) =>
      `Skica: ${stateDescriptor(e.status).label.sk.toLowerCase()}, stupňov voľnosti ${e.dof}`,
  },
  selection: {
    en: (e: { name: string }) => `Selected ${e.name}`,
    cs: (e: { name: string }) => `Vybráno ${e.name}`,
    sk: (e: { name: string }) => `Vybrané ${e.name}`,
  },
};

export interface CadTreeItem {
  id: string;
  label: string;
  kind: 'group' | 'feature' | 'component' | 'render';
  level: number;
  posInSet: number;
  setSize: number;
  state?: CadStateId;
  stateLabel?: string;
  altText?: string;
}

export const GROUP_LABELS = {
  features: { en: 'Timeline', cs: 'Časová osa', sk: 'Časová os' },
  components: { en: 'Components', cs: 'Komponenty', sk: 'Komponenty' },
  renders: { en: 'Renders', cs: 'Rendery', sk: 'Rendery' },
} as const;

export const CAD_TERMINOLOGY: Array<{ id: string; label: Record<CadLocale, string> }> = [
  { id: 'sketch', label: { en: 'Sketch', cs: 'Skica', sk: 'Skica' } },
  { id: 'feature', label: { en: 'Feature', cs: 'Prvek', sk: 'Prvok' } },
  { id: 'joint', label: { en: 'Joint', cs: 'Vazba sestavy', sk: 'Väzba zostavy' } },
  { id: 'body', label: { en: 'Body', cs: 'Těleso', sk: 'Teleso' } },
  { id: 'component', label: { en: 'Component', cs: 'Komponenta', sk: 'Komponent' } },
  { id: 'extrude', label: { en: 'Extrude', cs: 'Vysunutí', sk: 'Vysunutie' } },
  { id: 'revolve', label: { en: 'Revolve', cs: 'Otočení', sk: 'Otočenie' } },
  { id: 'fillet', label: { en: 'Fillet', cs: 'Zaoblení', sk: 'Zaoblenie' } },
  { id: 'chamfer', label: { en: 'Chamfer', cs: 'Zkosení', sk: 'Skosenie' } },
  { id: 'constraint', label: { en: 'Constraint', cs: 'Vazba', sk: 'Väzba' } },
  { id: 'dimension', label: { en: 'Dimension', cs: 'Kóta', sk: 'Kóta' } },
  { id: 'timeline', label: { en: 'Timeline', cs: 'Časová osa', sk: 'Časová os' } },
  { id: 'browser', label: { en: 'Browser', cs: 'Prohlížeč modelu', sk: 'Prehliadač modelu' } },
  { id: 'assembly', label: { en: 'Assembly', cs: 'Sestava', sk: 'Zostava' } },
  { id: 'drawing', label: { en: 'Drawing', cs: 'Výkres', sk: 'Výkres' } },
  { id: 'render', label: { en: 'Render', cs: 'Render', sk: 'Render' } },
  { id: 'parameter', label: { en: 'Parameter', cs: 'Parametr', sk: 'Parameter' } },
  { id: 'suppressed', label: { en: 'Suppressed', cs: 'Potlačeno', sk: 'Potlačené' } },
];

export const CAD_KEYBOARD_HELP: Array<{
  keys: string;
  action: Record<CadLocale, string>;
}> = [
  {
    keys: 'ArrowUp/ArrowDown',
    action: {
      en: 'Move in browser tree / timeline',
      cs: 'Pohyb v prohlížeči modelu / časové ose',
      sk: 'Pohyb v prehliadači modelu / časovej osi',
    },
  },
  {
    keys: 'Home/End',
    action: {
      en: 'First / last tree item',
      cs: 'První / poslední položka',
      sk: 'Prvá / posledná položka',
    },
  },
  {
    keys: 'PageUp/PageDown',
    action: {
      en: 'Page through tree items',
      cs: 'Stránkování položek',
      sk: 'Stránkovanie položiek',
    },
  },
  {
    keys: 'Enter',
    action: {
      en: 'Select / activate tree item',
      cs: 'Vybrat / aktivovat položku',
      sk: 'Vybrať / aktivovať položku',
    },
  },
  { keys: 'L', action: { en: 'Sketch line', cs: 'Čára skici', sk: 'Čiara skice' } },
  { keys: 'C', action: { en: 'Sketch circle', cs: 'Kružnice skici', sk: 'Kružnica skice' } },
  { keys: 'E', action: { en: 'Extrude', cs: 'Vysunutí', sk: 'Vysunutie' } },
  { keys: 'Q', action: { en: 'Press/pull', cs: 'Stlačit/vytáhnout', sk: 'Stlačiť/vytiahnuť' } },
  { keys: 'S', action: { en: 'Shortcut bar', cs: 'Panel zkratek', sk: 'Panel skratiek' } },
  {
    keys: 'Esc',
    action: {
      en: 'Cancel / clear selection',
      cs: 'Zrušit / vymazat výběr',
      sk: 'Zrušiť / vymazať výber',
    },
  },
];

export type CadDiagnosticCode =
  | 'recompute-failed'
  | 'solver-conflicting'
  | 'solver-redundant'
  | 'invalid-dimension'
  | 'kernel-unavailable';

export const DIAGNOSTICS: Record<
  CadDiagnosticCode,
  Record<CadLocale, (params: Record<string, string | number>) => string>
> = {
  'recompute-failed': {
    en: (p) => `Recompute failed at ${p.feature ?? 'feature'}: ${p.message ?? ''}`,
    cs: (p) => `Přepočet selhal u prvku ${p.feature ?? ''}: ${p.message ?? ''}`,
    sk: (p) => `Prepočet zlyhal pri prvku ${p.feature ?? ''}: ${p.message ?? ''}`,
  },
  'solver-conflicting': {
    en: (p) => `Conflicting constraints: ${p.count ?? 0}`,
    cs: (p) => `Konfliktní vazby: ${p.count ?? 0}`,
    sk: (p) => `Konfliktné väzby: ${p.count ?? 0}`,
  },
  'solver-redundant': {
    en: (p) => `Redundant constraints: ${p.count ?? 0}`,
    cs: (p) => `Redundantní vazby: ${p.count ?? 0}`,
    sk: (p) => `Redundantné väzby: ${p.count ?? 0}`,
  },
  'invalid-dimension': {
    en: (p) => `Invalid dimension ${p.name ?? ''}: ${p.value ?? ''} ${p.unit ?? ''}`,
    cs: (p) => `Neplatná kóta ${p.name ?? ''}: ${p.value ?? ''} ${p.unit ?? ''}`,
    sk: (p) => `Neplatná kóta ${p.name ?? ''}: ${p.value ?? ''} ${p.unit ?? ''}`,
  },
  'kernel-unavailable': {
    en: () => 'CAD kernel unavailable; geometry unchanged',
    cs: () => 'CAD jádro nedostupné; geometrie beze změny',
    sk: () => 'CAD jadro nedostupné; geometria bez zmeny',
  },
};

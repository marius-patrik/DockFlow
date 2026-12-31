/**
 * CAD slice 17 pure logic: accessibility (§18) + internationalisation
 * foundations (§19) — contract .agents/plans/cad-accessibility-i18n.md.
 * Prefs/alt-text normalisation, colour-independent state descriptors,
 * colour-vision-safe sequential colour maps, viewport contrast checks,
 * screen-reader announcements, the accessible browser/timeline tree
 * model, locale number/date/plural/dimension formatting, EN/CS/SK
 * terminology, keyboard help and localised diagnostics. No DOM here so
 * the panel, the server procedures and the tests share one engine.
 * Contrast maths and the roving-list keyboard model are reused from
 * music-accessibility (one implementation app-wide).
 */

import type { CadAccessibilityState, CadDesign } from '@dockflow/lib/cad/cad-types';
import { getCadHost } from '@dockflow/lib/components/cad/cad-host/get-cad-host';

/** Roving-list keyboard model, injected through the cad host from
 * music-accessibility (one implementation app-wide). */
export function nextListIndex(
  current: number,
  key: string,
  count: number,
  pageSize?: number,
): number {
  return getCadHost().music.nextListIndex(current, key, count, pageSize);
}

export function typeaheadIndex(labels: string[], query: string, from?: number): number {
  return getCadHost().music.typeaheadIndex(labels, query, from);
}

export type CadLocale = 'en' | 'cs' | 'sk';

export function normalizeCadLocale(raw: string | null | undefined): CadLocale {
  const base = (raw ?? 'en').toLowerCase().split('-')[0];
  return base === 'cs' || base === 'sk' ? base : 'en';
}

export const INTL_LOCALE: Record<CadLocale, string> = { en: 'en-GB', cs: 'cs-CZ', sk: 'sk-SK' };

// --- Prefs + alt text ----------------------------------------------------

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

function cleanAltRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim())
      out[key.slice(0, 100)] = value.trim().slice(0, 500);
    if (Object.keys(out).length >= 500) break;
  }
  return out;
}

export function normalizeCadAccessibility(
  raw: Partial<CadAccessibilityState> | null | undefined,
): CadAccessibilityState {
  const prefs = (raw?.prefs ?? {}) as Partial<CadAccessibilityState['prefs']>;
  const scale = Number(prefs.textScale);
  return {
    prefs: {
      announce: prefs.announce !== false,
      highContrastViewport: prefs.highContrastViewport === true,
      colourMap:
        prefs.colourMap === 'cividis' || prefs.colourMap === 'monochrome'
          ? prefs.colourMap
          : 'viridis',
      motion: prefs.motion === 'reduced' || prefs.motion === 'full' ? prefs.motion : 'system',
      largeTargets: prefs.largeTargets === true,
      textScale: Number.isFinite(scale) ? Math.min(1.5, Math.max(1, scale)) : 1,
    },
    designAltText:
      typeof raw?.designAltText === 'string' ? raw.designAltText.trim().slice(0, 1000) : '',
    componentAltText: cleanAltRecord(raw?.componentAltText),
    renderAltText: cleanAltRecord(raw?.renderAltText),
  };
}

/** Alt text for a component/render, falling back to its name. */
export function altTextFor(
  state: CadAccessibilityState,
  kind: 'design' | 'component' | 'render',
  id: string,
  fallbackName: string,
): string {
  const stored =
    kind === 'design'
      ? state.designAltText
      : kind === 'component'
        ? state.componentAltText[id]
        : state.renderAltText[id];
  return stored?.trim() ? stored : fallbackName;
}

// --- Colour-independent state ---------------------------------------------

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

export function stateDescriptor(id: CadStateId): CadStateDescriptor {
  return (
    CAD_STATE_DESCRIPTORS.find((entry) => entry.id === id) ??
    (CAD_STATE_DESCRIPTORS[9] as CadStateDescriptor)
  );
}

// --- Colour-vision-safe sequential colour maps ----------------------------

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

function toHex(value: number): string {
  return Math.round(Math.min(255, Math.max(0, value)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

/** Sample a colour map at fraction 0..1 (linear interpolation, clamped). */
export function colourMapAt(
  map: CadAccessibilityState['prefs']['colourMap'],
  fraction: number,
): string {
  const stops = CAD_COLOUR_MAPS[map].stops;
  const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  const position = clamped * (stops.length - 1);
  const lower = Math.min(stops.length - 2, Math.floor(position));
  const mix = position - lower;
  const a = getCadHost().music.hexToRgb(stops[lower] as string) ?? { r: 0, g: 0, b: 0 };
  const b = getCadHost().music.hexToRgb(stops[lower + 1] as string) ?? a;
  return `#${toHex(a.r + (b.r - a.r) * mix)}${toHex(a.g + (b.g - a.g) * mix)}${toHex(a.b + (b.b - a.b) * mix)}`;
}

// --- Locale formatting (§19) ----------------------------------------------

export function formatCadNumber(
  value: number,
  locale: CadLocale,
  options: { precision?: number; unit?: string } = {},
): string {
  const precision = Math.min(6, Math.max(0, options.precision ?? 2));
  const formatted = new Intl.NumberFormat(INTL_LOCALE[locale], {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(Number.isFinite(value) ? value : 0);
  return options.unit ? `${formatted} ${options.unit}` : formatted;
}

/** Dimension field label with unit, for assistive tech. */
export function dimensionLabel(
  name: string,
  value: number,
  unit: string,
  locale: CadLocale,
  precision = 2,
): string {
  return `${name}: ${formatCadNumber(value, locale, { precision, unit })}`;
}

export function formatCadDate(iso: string, locale: CadLocale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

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

/** Localised count with correct CS/SK plural category. */
export function formatCadCount(count: number, noun: CadCountNoun, locale: CadLocale): string {
  const category = new Intl.PluralRules(INTL_LOCALE[locale]).select(count);
  const forms = COUNT_FORMS[noun][locale];
  const word = forms[category] ?? forms.other ?? noun;
  return `${formatCadNumber(count, locale, { precision: 0 })} ${word}`;
}

/** Legend stops with localised value labels (never colour-only). */
export function colourMapLegend(
  map: CadAccessibilityState['prefs']['colourMap'],
  min: number,
  max: number,
  unit: string,
  locale: CadLocale,
  count = 5,
): Array<{ fraction: number; colour: string; label: string }> {
  const steps = Math.min(11, Math.max(2, Math.floor(count) || 5));
  return Array.from({ length: steps }, (_, index) => {
    const fraction = index / (steps - 1);
    return {
      fraction,
      colour: colourMapAt(map, fraction),
      label: formatCadNumber(min + (max - min) * fraction, locale, { unit }),
    };
  });
}

// --- Viewport contrast ------------------------------------------------------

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

export function viewportContrastCheck(colours: {
  background: string;
  edge: string;
  face: string;
  highlight: string;
  text?: string | undefined;
}): { background: string; entries: ViewportContrastEntry[]; allPass: boolean } {
  const entries = (['edge', 'face', 'highlight', 'text'] as const)
    .filter((role) => role !== 'text' || colours.text)
    .map((role) => {
      const colour = colours[role] as string;
      const ratio = getCadHost().music.contrastRatio(colour, colours.background);
      return { role, colour, ratio, passes: ratio >= (role === 'text' ? 4.5 : 3) };
    });
  return { background: colours.background, entries, allPass: entries.every((e) => e.passes) };
}

// --- Announcements ------------------------------------------------------------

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

export function cadAnnouncement(
  event: CadAnnouncementEvent,
  locale: CadLocale,
): { politeness: 'polite' | 'assertive'; text: string } {
  const render = ANNOUNCE_TEXT[event.kind][locale] as (e: CadAnnouncementEvent) => string;
  return {
    politeness: event.kind === 'recompute-error' ? 'assertive' : 'polite',
    text: render(event),
  };
}

// --- Accessible browser tree + timeline --------------------------------------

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

/**
 * Browser tree + timeline as flat treeitems: groups at level 1, entries
 * at level 2 with position-in-set and colour-independent state text, so
 * `role="tree"` rendering and keyboard operation share one model.
 */
export function accessibleCadTree(design: CadDesign, locale: CadLocale): CadTreeItem[] {
  const state = normalizeCadAccessibility(design.accessibility);
  const items: CadTreeItem[] = [];
  const pushGroup = (
    id: string,
    label: string,
    children: Array<Omit<CadTreeItem, 'level' | 'posInSet' | 'setSize'>>,
  ) => {
    items.push({ id, label, kind: 'group', level: 1, posInSet: 1, setSize: 1 });
    children.forEach((child, index) => {
      items.push({ ...child, level: 2, posInSet: index + 1, setSize: children.length });
    });
  };
  pushGroup(
    'group:features',
    `${GROUP_LABELS.features[locale]} (${formatCadCount(design.features.length, 'feature', locale)})`,
    design.features.map((feature) => {
      const suppressed = 'suppressed' in feature && feature.suppressed === true;
      const hidden = 'visible' in feature && feature.visible === false;
      const stateId: CadStateId | undefined = suppressed
        ? 'suppressed'
        : hidden
          ? 'hidden'
          : undefined;
      return {
        id: `feature:${feature.id}`,
        label: feature.name,
        kind: 'feature' as const,
        ...(stateId ? { state: stateId, stateLabel: stateDescriptor(stateId).label[locale] } : {}),
      };
    }),
  );
  const components = design.components ?? [];
  if (components.length) {
    pushGroup(
      'group:components',
      `${GROUP_LABELS.components[locale]} (${formatCadCount(components.length, 'component', locale)})`,
      components.map((component) => ({
        id: `component:${component.id}`,
        label: component.name,
        kind: 'component' as const,
        altText: altTextFor(state, 'component', component.id, component.name),
        ...(component.suppressed
          ? {
              state: 'suppressed' as CadStateId,
              stateLabel: stateDescriptor('suppressed').label[locale],
            }
          : {}),
      })),
    );
  }
  const renders = design.renderGallery ?? [];
  if (renders.length) {
    pushGroup(
      'group:renders',
      GROUP_LABELS.renders[locale],
      renders.map((entry) => ({
        id: `render:${entry.id}`,
        label: entry.name,
        kind: 'render' as const,
        altText: altTextFor(state, 'render', entry.id, entry.name),
      })),
    );
  }
  return items;
}

// --- Terminology, keyboard help, diagnostics (§19) ----------------------------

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

export function cadTerm(id: string, locale: CadLocale): string {
  return CAD_TERMINOLOGY.find((term) => term.id === id)?.label[locale] ?? id;
}

/** Layout-independent key label: physical key names, Mod for Cmd/Ctrl. */
export function keyLabel(binding: string): string {
  return binding
    .split('+')
    .map((part) => {
      const key = part.trim().toLowerCase();
      if (key === 'mod' || key === 'cmd' || key === 'ctrl' || key === 'control') return 'Mod';
      if (key === 'alt' || key === 'option') return 'Alt';
      if (key === 'shift') return 'Shift';
      if (key === 'esc' || key === 'escape') return 'Esc';
      if (key === 'enter' || key === 'return') return 'Enter';
      return key.length === 1 ? key.toUpperCase() : key[0]?.toUpperCase() + key.slice(1);
    })
    .join('+');
}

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

/** Localised diagnostic with parameter values intact. */
export function cadDiagnostic(
  code: CadDiagnosticCode,
  params: Record<string, string | number>,
  locale: CadLocale,
): string {
  return DIAGNOSTICS[code][locale](params).trim();
}

// --- Motion / targets / text ---------------------------------------------------

/**
 * Reduced-motion decision for turntable/animation: CAD pref wins,
 * otherwise the shell/system setting (passed in) decides.
 */
export function cadMotionDecision(
  prefs: CadAccessibilityState['prefs'],
  systemReduced: boolean,
): { reduced: boolean; fpsCap: number } {
  return getCadHost().music.reducedMotionDecision(prefs.motion, systemReduced);
}

/** Minimum touch target px: large-targets pref or shell touch mode → 44. */
export function cadTargetSizePx(
  prefs: CadAccessibilityState['prefs'],
  shellTouchMode: boolean,
): number {
  return prefs.largeTargets || shellTouchMode ? 44 : 28;
}

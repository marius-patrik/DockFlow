import type { PcbHelpTopic } from './pcb-themes';

export const PCB_HELP_TOPICS: PcbHelpTopic[] = [
  {
    id: 'schematic-editor',
    title: 'Schematic editor manual',
    body: 'Placing symbols, wiring, labels, buses, hierarchy, annotation and ERC.',
    url: 'https://docs.kicad.org/9.0/en/eeschema/eeschema.html',
  },
  {
    id: 'pcb-editor',
    title: 'PCB editor manual',
    body: 'Placement, interactive routing, zones, design rules, DRC and length tuning.',
    url: 'https://docs.kicad.org/9.0/en/pcbnew/pcbnew.html',
  },
  {
    id: 'getting-started',
    title: 'Getting started with KiCad',
    body: 'The schematic-to-board workflow, libraries, footprints and fabrication outputs.',
    url: 'https://docs.kicad.org/9.0/en/getting_started_in_kicad/getting_started_in_kicad.html',
  },
  {
    id: 'hotkeys',
    title: 'Hotkey reference',
    body: 'KiCad-default hotkeys: A add symbol, W wire, L label, X route, V via, B fill zones, F8 update PCB.',
    url: 'https://docs.kicad.org/9.0/en/eeschema/eeschema.html#hotkeys',
  },
];

export interface PcbHelpResult {
  kind: 'command' | 'topic';
  id: string;
  title: string;
  detail: string;
  score: number;
}

export interface PcbOmnibarEntry {
  kind: 'symbol' | 'footprint' | 'net' | 'sheet' | 'command';
  id: string;
  label: string;
  description: string;
  group: string;
}

export interface PcbOmnibarIndex {
  symbols: Array<{ libId: string; description: string }>;
  footprints: Array<{ libId: string; description: string }>;
  nets: string[];
  sheets: string[];
}

export type PcbContextTargetType =
  | 'kicad-symbol'
  | 'kicad-wire'
  | 'kicad-label'
  | 'kicad-footprint'
  | 'kicad-pad'
  | 'kicad-track'
  | 'kicad-via'
  | 'kicad-zone'
  | 'kicad-net'
  | 'kicad-sheet'
  | 'kicad-canvas'
  | 'kicad-board-canvas';

export const PCB_CONTEXT_TARGETS: PcbContextTargetType[] = [
  'kicad-symbol',
  'kicad-wire',
  'kicad-label',
  'kicad-footprint',
  'kicad-pad',
  'kicad-track',
  'kicad-via',
  'kicad-zone',
  'kicad-net',
  'kicad-sheet',
  'kicad-canvas',
  'kicad-board-canvas',
];

export type AnnouncementLocale = 'en' | 'cs' | 'sk';

export const ANNOUNCEMENT_TEMPLATES: Record<
  AnnouncementLocale,
  { selected: string; cleared: string; net: string; marker: string; clean: string }
> = {
  en: {
    selected: 'Selected {label} at {x}, {y}',
    cleared: 'Selection cleared',
    net: 'Net {name}, {count} connections',
    marker: '{severity}: {message}',
    clean: '{check} clean, no markers',
  },
  cs: {
    selected: 'Vybráno {label} na {x}, {y}',
    cleared: 'Výběr zrušen',
    net: 'Síť {name}, {count} připojení',
    marker: '{severity}: {message}',
    clean: '{check} v pořádku, žádné značky',
  },
  sk: {
    selected: 'Vybrané {label} na {x}, {y}',
    cleared: 'Výber zrušený',
    net: 'Sieť {name}, {count} pripojení',
    marker: '{severity}: {message}',
    clean: '{check} v poriadku, žiadne značky',
  },
};

export interface PlaceableItem {
  uuid: string;
  x: number;
  y: number;
  angle: number;
  mirror?: 'x' | 'y' | undefined;
}

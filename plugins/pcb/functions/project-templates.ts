export interface ProjectTemplate {
  id: string;
  name: string;
  category: 'General' | 'Arduino shields' | 'Raspberry Pi HATs' | 'Eurocard' | 'Fab presets';
  description: string;
  board: {
    widthMm: number;
    heightMm: number;
    thicknessMm: number;
    copperLayers: 2 | 4;
    clearanceMm: number;
    trackWidthMm: number;
    viaSizeMm: number;
    viaDrillMm: number;
  };
  variables: Record<string, string>;
  readme: string;
}

export const base = {
  thicknessMm: 1.6,
  copperLayers: 2 as const,
  clearanceMm: 0.2,
  trackWidthMm: 0.25,
  viaSizeMm: 0.6,
  viaDrillMm: 0.3,
};

export const BUILTIN_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'blank',
    name: 'Blank project',
    category: 'General',
    description: 'Empty schematic and board, KiCad default rules.',
    board: { ...base, widthMm: 100, heightMm: 80 },
    variables: { TITLE: '${PROJECT}', REVISION: 'A' },
    readme: '# ${PROJECT}\n\nRevision ${REVISION}. Created from the blank template.\n',
  },
  {
    id: 'arduino-uno-shield',
    name: 'Arduino Uno shield',
    category: 'Arduino shields',
    description: '68.6 × 53.3 mm shield outline matching the Uno R3 footprint.',
    board: { ...base, widthMm: 68.6, heightMm: 53.3 },
    variables: { TITLE: '${PROJECT} shield', REVISION: 'A' },
    readme: '# ${PROJECT}\n\nArduino Uno shield, revision ${REVISION}.\n',
  },
  {
    id: 'raspberry-pi-hat',
    name: 'Raspberry Pi HAT',
    category: 'Raspberry Pi HATs',
    description: '65 × 56 mm HAT outline per the Raspberry Pi HAT specification.',
    board: { ...base, widthMm: 65, heightMm: 56 },
    variables: { TITLE: '${PROJECT} HAT', REVISION: 'A', VENDOR: '' },
    readme: '# ${PROJECT}\n\nRaspberry Pi HAT by ${VENDOR}, revision ${REVISION}.\n',
  },
  {
    id: 'eurocard-100x160',
    name: 'Eurocard 100 × 160',
    category: 'Eurocard',
    description: 'Full Eurocard (3U) outline, 100 × 160 mm.',
    board: { ...base, widthMm: 160, heightMm: 100 },
    variables: { TITLE: '${PROJECT}', REVISION: 'A' },
    readme: '# ${PROJECT}\n\nEurocard 100 × 160, revision ${REVISION}.\n',
  },
  {
    id: 'eurocard-100x80',
    name: 'Eurocard 100 × 80',
    category: 'Eurocard',
    description: 'Half Eurocard outline, 100 × 80 mm.',
    board: { ...base, widthMm: 80, heightMm: 100 },
    variables: { TITLE: '${PROJECT}', REVISION: 'A' },
    readme: '# ${PROJECT}\n\nEurocard 100 × 80, revision ${REVISION}.\n',
  },
  {
    id: 'fab-2layer-16',
    name: 'Fab preset: 2-layer 1.6 mm',
    category: 'Fab presets',
    description: 'Standard 2-layer fab rules: 0.127 mm min clearance/track, 0.45/0.2 mm via.',
    board: {
      ...base,
      widthMm: 100,
      heightMm: 100,
      clearanceMm: 0.127,
      trackWidthMm: 0.127,
      viaSizeMm: 0.45,
      viaDrillMm: 0.2,
    },
    variables: { TITLE: '${PROJECT}', REVISION: 'A' },
    readme: '# ${PROJECT}\n\n2-layer 1.6 mm fab preset, revision ${REVISION}.\n',
  },
  {
    id: 'fab-4layer-16',
    name: 'Fab preset: 4-layer 1.6 mm',
    category: 'Fab presets',
    description: '4-layer stackup (signal/GND/PWR/signal) with standard fab rules.',
    board: {
      ...base,
      widthMm: 100,
      heightMm: 100,
      copperLayers: 4,
      clearanceMm: 0.1,
      trackWidthMm: 0.1,
      viaSizeMm: 0.45,
      viaDrillMm: 0.2,
    },
    variables: { TITLE: '${PROJECT}', REVISION: 'A' },
    readme: '# ${PROJECT}\n\n4-layer 1.6 mm fab preset, revision ${REVISION}.\n',
  },
  {
    id: 'fab-2layer-08',
    name: 'Fab preset: 2-layer 0.8 mm',
    category: 'Fab presets',
    description: 'Thin 0.8 mm 2-layer board for enclosures and card-edge designs.',
    board: { ...base, widthMm: 100, heightMm: 100, thicknessMm: 0.8 },
    variables: { TITLE: '${PROJECT}', REVISION: 'A' },
    readme: '# ${PROJECT}\n\n2-layer 0.8 mm fab preset, revision ${REVISION}.\n',
  },
];

export interface ProjectFileText {
  path: string;
  text: string;
}

/** Recent projects list: pinned first, then most recent, capped. */
export interface RecentProject {
  path: string;
  name: string;
  pinned: boolean;
  missing: boolean;
  openedAt: number;
}

export const RECENT_CAP = 20;

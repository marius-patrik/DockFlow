/**
 * KiCad project templates + recent projects (parity §1 Templates /
 * Project model). Built-in templates carry a board outline, stackup and
 * design-rule preset; instantiation substitutes template variables and
 * emits a complete project file set (`.kicad_pro`/`.kicad_prl`/
 * `.kicad_sch`/`.kicad_pcb`/README) in KiCad formats. User templates are
 * the same shape plus `meta/info.html` + `icon.svg`, matching KiCad's
 * template directory convention.
 */
import { type Board, emptyBoard, serializeBoard } from './board';
import {
  defaultProject,
  defaultProjectLocal,
  serializeProject,
  serializeProjectLocal,
  setTextVariable,
  substituteTextVariables,
} from './project';
import { emptySchematic, newUuid, serializeSchematic } from './schematic';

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

const base = {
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

export function templateById(id: string): ProjectTemplate {
  const template = BUILTIN_TEMPLATES.find((entry) => entry.id === id);
  if (!template) throw new Error(`Unknown project template: ${id}`);
  return template;
}

export function templatesByCategory(): Array<{ category: string; templates: ProjectTemplate[] }> {
  const categories: string[] = [];
  for (const template of BUILTIN_TEMPLATES) {
    if (!categories.includes(template.category)) categories.push(template.category);
  }
  return categories.map((category) => ({
    category,
    templates: BUILTIN_TEMPLATES.filter((template) => template.category === category),
  }));
}

/** Board document for a template: outline rectangle + stackup + rules. */
export function templateBoard(template: ProjectTemplate): Board {
  const board = emptyBoard();
  board.thickness = template.board.thicknessMm;
  board.setup = {
    clearance: template.board.clearanceMm,
    trackWidth: template.board.trackWidthMm,
    viaSize: template.board.viaSizeMm,
    viaDrill: template.board.viaDrillMm,
  };
  if (template.board.copperLayers === 4) {
    board.layers = [
      { id: 0, name: 'F.Cu', type: 'signal' },
      { id: 4, name: 'In1.Cu', type: 'power' },
      { id: 6, name: 'In2.Cu', type: 'power' },
      { id: 2, name: 'B.Cu', type: 'signal' },
      ...board.layers.filter((layer) => layer.name !== 'F.Cu' && layer.name !== 'B.Cu'),
    ];
  }
  board.graphics.push({
    uuid: newUuid(),
    kind: 'rect',
    layer: 'Edge.Cuts',
    start: [0, 0],
    end: [template.board.widthMm, template.board.heightMm],
    width: 0.1,
  });
  return board;
}

export interface ProjectFileText {
  path: string;
  text: string;
}

/**
 * Instantiate a template: variables merge over template defaults,
 * `${PROJECT}` resolves to the project name, and every emitted file has
 * its variables substituted.
 */
export function instantiateTemplate(
  template: ProjectTemplate,
  name: string,
  variables: Record<string, string> = {},
): ProjectFileText[] {
  const project = defaultProject(name);
  const vars: Record<string, string> = {
    ...template.variables,
    ...variables,
    PROJECT: project.name,
  };
  for (const [key, value] of Object.entries(vars)) {
    if (key !== 'PROJECT') setTextVariable(project, key, substituteTextVariables(value, vars));
  }
  const netSettings = project.raw.net_settings as
    | { classes?: Array<Record<string, unknown>> }
    | undefined;
  const defaultClass = netSettings?.classes?.[0];
  if (defaultClass) {
    defaultClass.clearance = template.board.clearanceMm;
    defaultClass.track_width = template.board.trackWidthMm;
    defaultClass.via_diameter = template.board.viaSizeMm;
    defaultClass.via_drill = template.board.viaDrillMm;
  }
  return [
    { path: `${project.name}.kicad_pro`, text: serializeProject(project) },
    { path: `${project.name}.kicad_prl`, text: serializeProjectLocal(defaultProjectLocal()) },
    { path: `${project.name}.kicad_sch`, text: serializeSchematic(emptySchematic()) },
    { path: `${project.name}.kicad_pcb`, text: serializeBoard(templateBoard(template)) },
    { path: 'README.md', text: substituteTextVariables(template.readme, vars) },
  ];
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Save a project as a user template: KiCad template directory shape —
 * project files plus `meta/info.html` and `icon.svg`, with a
 * `template.json` manifest Dockflow reads back.
 */
export function saveAsTemplate(
  files: ProjectFileText[],
  meta: { name: string; description: string; category?: string },
): ProjectFileText[] {
  const manifest: ProjectTemplate = {
    id: meta.name
      .trim()
      .toLowerCase()
      .replace(/[^\w]+/g, '-'),
    name: meta.name,
    category: 'General',
    description: meta.description,
    board: { ...base, widthMm: 100, heightMm: 80 },
    variables: { TITLE: '${PROJECT}', REVISION: 'A' },
    readme: `# \${PROJECT}\n\n${meta.description}\n`,
  };
  const info = [
    '<!DOCTYPE html>',
    '<html><head><meta charset="utf-8">',
    `<title>${escapeHtml(meta.name)}</title></head><body>`,
    `<h1>${escapeHtml(meta.name)}</h1>`,
    `<p>${escapeHtml(meta.description)}</p>`,
    '</body></html>',
    '',
  ].join('\n');
  const icon =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
    '<rect x="4" y="4" width="56" height="56" rx="6" fill="#1a7f4b"/>' +
    '<circle cx="20" cy="20" r="5" fill="#f2c14e"/><circle cx="44" cy="44" r="5" fill="#f2c14e"/>' +
    '<path d="M20 20h24v24" stroke="#f2c14e" stroke-width="4" fill="none"/></svg>\n';
  return [
    ...files,
    { path: 'meta/info.html', text: info },
    { path: 'icon.svg', text: icon },
    { path: 'template.json', text: `${JSON.stringify(manifest, null, 2)}\n` },
  ];
}

/** Read a user template manifest (`template.json`) back into a template. */
export function parseUserTemplate(text: string): ProjectTemplate {
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null) throw new Error('Invalid template manifest');
  const record = parsed as Record<string, unknown>;
  if (typeof record.id !== 'string' || typeof record.name !== 'string') {
    throw new Error('Invalid template manifest: id and name are required');
  }
  const board = (record.board ?? {}) as Record<string, unknown>;
  const number = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return {
    id: record.id,
    name: record.name,
    category: 'General',
    description: typeof record.description === 'string' ? record.description : '',
    board: {
      widthMm: number(board.widthMm, 100),
      heightMm: number(board.heightMm, 80),
      thicknessMm: number(board.thicknessMm, 1.6),
      copperLayers: board.copperLayers === 4 ? 4 : 2,
      clearanceMm: number(board.clearanceMm, 0.2),
      trackWidthMm: number(board.trackWidthMm, 0.25),
      viaSizeMm: number(board.viaSizeMm, 0.6),
      viaDrillMm: number(board.viaDrillMm, 0.3),
    },
    variables:
      typeof record.variables === 'object' && record.variables !== null
        ? (record.variables as Record<string, string>)
        : {},
    readme: typeof record.readme === 'string' ? record.readme : '# ${PROJECT}\n',
  };
}

/** Recent projects list: pinned first, then most recent, capped. */
export interface RecentProject {
  path: string;
  name: string;
  pinned: boolean;
  missing: boolean;
  openedAt: number;
}

const RECENT_CAP = 20;

function sortRecent(list: RecentProject[]): RecentProject[] {
  return [...list]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.openedAt - a.openedAt)
    .slice(0, RECENT_CAP);
}

export function addRecentProject(
  list: RecentProject[],
  entry: { path: string; name: string },
  now = Date.now(),
): RecentProject[] {
  const existing = list.find((item) => item.path === entry.path);
  const next = list.filter((item) => item.path !== entry.path);
  next.push({
    path: entry.path,
    name: entry.name,
    pinned: existing?.pinned ?? false,
    missing: false,
    openedAt: now,
  });
  return sortRecent(next);
}

export function removeRecentProject(list: RecentProject[], path: string): RecentProject[] {
  return list.filter((item) => item.path !== path);
}

export function toggleRecentPin(list: RecentProject[], path: string): RecentProject[] {
  return sortRecent(
    list.map((item) => (item.path === path ? { ...item, pinned: !item.pinned } : item)),
  );
}

/** Clear unpinned entries; pinned projects survive a clear. */
export function clearRecentProjects(list: RecentProject[]): RecentProject[] {
  return list.filter((item) => item.pinned);
}

export function markRecentMissing(list: RecentProject[], existingPaths: string[]): RecentProject[] {
  const existing = new Set(existingPaths);
  return list.map((item) => ({ ...item, missing: !existing.has(item.path) }));
}

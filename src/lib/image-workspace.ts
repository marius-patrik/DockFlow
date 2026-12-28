/**
 * Slice 12 pure logic: workspaces + panel catalogue + menu/shortcut
 * customisation (§22), preferences model (§23), performance estimation,
 * units/rulers, transparency grid, colour-blind proof simulation (§25)
 * and the home-screen recent list. No DOM, no I/O: the server persists
 * the state per account and the panel renders it; every value is
 * normalised/clamped here so stored junk can never break the editor.
 * Dockflow's own shell customisation (profiles, theme vars, keybindings)
 * remains the outer layer — this is the Image panel's Photoshop-shaped
 * workspace/preference surface inside it, with no profile special cases.
 */
import type { PartialUndefined } from './omit-undefined';

// --- Panel catalogue (§22) -------------------------------------------------

export interface ImagePanelInfo {
  id: string;
  label: string;
  group: string;
}

const panel = (id: string, label: string, group: string): ImagePanelInfo => ({ id, label, group });

export const IMAGE_PANELS: ImagePanelInfo[] = [
  panel('layers', 'Layers', 'core'),
  panel('channels', 'Channels', 'core'),
  panel('paths', 'Paths', 'core'),
  panel('properties', 'Properties', 'core'),
  panel('adjustments', 'Adjustments', 'colour'),
  panel('libraries', 'Libraries', 'assets'),
  panel('colour', 'Colour', 'colour'),
  panel('swatches', 'Swatches', 'colour'),
  panel('gradients', 'Gradients', 'colour'),
  panel('patterns', 'Patterns', 'assets'),
  panel('brushes', 'Brushes', 'painting'),
  panel('brush-settings', 'Brush Settings', 'painting'),
  panel('clone-source', 'Clone Source', 'painting'),
  panel('history', 'History', 'core'),
  panel('actions', 'Actions', 'automation'),
  panel('tool-presets', 'Tool Presets', 'core'),
  panel('navigator', 'Navigator', 'view'),
  panel('histogram', 'Histogram', 'colour'),
  panel('info', 'Info', 'view'),
  panel('character', 'Character', 'type'),
  panel('paragraph', 'Paragraph', 'type'),
  panel('character-styles', 'Character Styles', 'type'),
  panel('paragraph-styles', 'Paragraph Styles', 'type'),
  panel('glyphs', 'Glyphs', 'type'),
  panel('layer-comps', 'Layer Comps', 'core'),
  panel('notes', 'Notes', 'review'),
  panel('timeline', 'Timeline', 'motion'),
  panel('measurement-log', 'Measurement Log', 'analysis'),
  panel('comments', 'Comments', 'review'),
  panel('discover', 'Discover', 'learn'),
  panel('3d', '3D', 'motion'),
  panel('learn', 'Learn', 'learn'),
  panel('extensions', 'Extensions', 'automation'),
  // Dockflow-native sections of the Image panel.
  panel('type-shapes', 'Type & Shapes', 'type'),
  panel('camera-raw', 'Camera Raw & Merge', 'colour'),
  panel('ai', 'AI', 'automation'),
  panel('analysis', 'History & Analysis', 'analysis'),
  panel('timeline-variables', 'Timeline & Variables', 'motion'),
  panel('automation', 'Actions & Automation', 'automation'),
  panel('workspace', 'Workspace & Preferences', 'core'),
];

const PANEL_IDS = new Set(IMAGE_PANELS.map((p) => p.id));

// --- Workspaces (§22) ------------------------------------------------------

export interface ImageWorkspace {
  id: string;
  name: string;
  builtin: boolean;
  /** Panels shown, in dock order. */
  panels: string[];
  /** Panels collapsed to icons. */
  iconicPanels: string[];
  optionsBar: boolean;
  toolbar: 'single' | 'double' | 'simplified';
  shortcut?: string | undefined;
}

const ws = (
  id: string,
  name: string,
  panels: string[],
  extra: Partial<ImageWorkspace> = {},
): ImageWorkspace => ({
  id,
  name,
  builtin: true,
  panels,
  iconicPanels: [],
  optionsBar: true,
  toolbar: 'single',
  ...extra,
});

export const BUILTIN_WORKSPACES: ImageWorkspace[] = [
  ws('essentials', 'Essentials', [
    'layers',
    'properties',
    'adjustments',
    'libraries',
    'history',
    'workspace',
  ]),
  ws('3d', '3D', ['3d', 'layers', 'properties', 'timeline', 'navigator']),
  ws('graphic-web', 'Graphic and Web', [
    'layers',
    'libraries',
    'character',
    'paragraph',
    'glyphs',
    'swatches',
    'gradients',
    'type-shapes',
  ]),
  ws('motion', 'Motion', ['timeline', 'layers', 'properties', 'timeline-variables', 'info']),
  ws('painting', 'Painting', [
    'brushes',
    'brush-settings',
    'colour',
    'swatches',
    'layers',
    'navigator',
    'tool-presets',
  ]),
  ws('photography', 'Photography', [
    'histogram',
    'adjustments',
    'camera-raw',
    'layers',
    'history',
    'navigator',
    'info',
  ]),
  ws('typography', 'Typography', [
    'character',
    'paragraph',
    'character-styles',
    'paragraph-styles',
    'glyphs',
    'layers',
    'type-shapes',
  ]),
];

export interface MenuCustomisation {
  hidden: string[];
  colours: Record<string, string>;
}

export interface ShortcutSet {
  name: string;
  bindings: Record<string, string>;
}

export interface WorkspaceState {
  activeWorkspaceId: string;
  customWorkspaces: ImageWorkspace[];
  /** Overrides applied on top of a built-in workspace (panel visibility). */
  builtinOverrides: Record<string, string[]>;
  locked: boolean;
  presentationMode: boolean;
  touchWorkspace: boolean;
  menuCustomisation: MenuCustomisation;
  shortcutSet: ShortcutSet;
  preferences: ImagePreferences;
}

export const DEFAULT_SHORTCUTS: Record<string, string> = {
  'file.new': 'mod+n',
  'file.open': 'mod+o',
  'file.save': 'mod+s',
  'file.export': 'mod+shift+e',
  'edit.undo': 'mod+z',
  'edit.redo': 'mod+shift+z',
  'edit.cut': 'mod+x',
  'edit.copy': 'mod+c',
  'edit.paste': 'mod+v',
  'edit.freeTransform': 'mod+t',
  'image.adjustments': 'mod+m',
  'layer.new': 'mod+shift+n',
  'layer.duplicate': 'mod+j',
  'select.all': 'mod+a',
  'select.deselect': 'mod+d',
  'select.inverse': 'mod+shift+i',
  'view.zoomIn': 'mod+=',
  'view.zoomOut': 'mod+-',
  'view.fit': 'mod+0',
  'tool.brush': 'b',
  'tool.eraser': 'e',
  'tool.move': 'v',
  'tool.marquee': 'm',
  'tool.lasso': 'l',
  'tool.crop': 'c',
  'tool.eyedropper': 'i',
  'tool.gradient': 'g',
  'tool.type': 't',
  'tool.pen': 'p',
  'tool.hand': 'h',
  'tool.zoom': 'z',
};

const cleanPanels = (value: unknown): string[] =>
  Array.isArray(value)
    ? [...new Set(value.filter((p): p is string => typeof p === 'string' && PANEL_IDS.has(p)))]
    : [];

export function normalizeWorkspace(
  raw: PartialUndefined<ImageWorkspace> | null | undefined,
): ImageWorkspace {
  const name =
    typeof raw?.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : 'Workspace';
  return {
    id:
      typeof raw?.id === 'string' && /^[\w-]+$/.test(raw.id)
        ? raw.id
        : `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    builtin: raw?.builtin === true,
    panels: cleanPanels(raw?.panels),
    iconicPanels: cleanPanels(raw?.iconicPanels),
    optionsBar: raw?.optionsBar !== false,
    toolbar: raw?.toolbar === 'double' || raw?.toolbar === 'simplified' ? raw.toolbar : 'single',
    ...(typeof raw?.shortcut === 'string' && raw.shortcut
      ? { shortcut: raw.shortcut.slice(0, 40) }
      : {}),
  };
}

export function allWorkspaces(state: WorkspaceState): ImageWorkspace[] {
  const builtins = BUILTIN_WORKSPACES.map((b) => {
    const override = state.builtinOverrides[b.id];
    return override ? { ...b, panels: cleanPanels(override) } : b;
  });
  return [...builtins, ...state.customWorkspaces];
}

export function activeWorkspace(state: WorkspaceState): ImageWorkspace {
  return (
    allWorkspaces(state).find((w) => w.id === state.activeWorkspaceId) ?? BUILTIN_WORKSPACES[0]
  );
}

/** Save (create or replace) a custom workspace; built-ins are never mutated. */
export function saveCustomWorkspace(
  state: WorkspaceState,
  workspace: PartialUndefined<ImageWorkspace>,
): WorkspaceState {
  const next = normalizeWorkspace({ ...workspace, builtin: false });
  if (BUILTIN_WORKSPACES.some((b) => b.id === next.id)) next.id = `custom-${next.id}`;
  return {
    ...state,
    customWorkspaces: [...state.customWorkspaces.filter((w) => w.id !== next.id), next].slice(-50),
    activeWorkspaceId: next.id,
  };
}

export function deleteCustomWorkspace(state: WorkspaceState, id: string): WorkspaceState {
  const customWorkspaces = state.customWorkspaces.filter((w) => w.id !== id);
  return {
    ...state,
    customWorkspaces,
    activeWorkspaceId: state.activeWorkspaceId === id ? 'essentials' : state.activeWorkspaceId,
  };
}

/** Reset a workspace: built-ins drop their override, customs are removed. */
export function resetWorkspace(state: WorkspaceState, id: string): WorkspaceState {
  if (BUILTIN_WORKSPACES.some((b) => b.id === id)) {
    const builtinOverrides = { ...state.builtinOverrides };
    delete builtinOverrides[id];
    return { ...state, builtinOverrides };
  }
  return deleteCustomWorkspace(state, id);
}

/** Toggle one panel in the active workspace (override for built-ins). */
export function toggleWorkspacePanel(
  state: WorkspaceState,
  workspaceId: string,
  panelId: string,
): WorkspaceState {
  if (!PANEL_IDS.has(panelId) || state.locked) return state;
  const current = allWorkspaces(state).find((w) => w.id === workspaceId);
  if (!current) return state;
  const panels = current.panels.includes(panelId)
    ? current.panels.filter((p) => p !== panelId)
    : [...current.panels, panelId];
  if (current.builtin) {
    return { ...state, builtinOverrides: { ...state.builtinOverrides, [workspaceId]: panels } };
  }
  return {
    ...state,
    customWorkspaces: state.customWorkspaces.map((w) =>
      w.id === workspaceId ? { ...w, panels } : w,
    ),
  };
}

// --- Menus + shortcuts (§22) ----------------------------------------------

export const IMAGE_MENUS = [
  'File',
  'Edit',
  'Image',
  'Layer',
  'Type',
  'Select',
  'Filter',
  '3D',
  'View',
  'Window',
  'Help',
] as const;

export function normalizeMenuCustomisation(
  raw: Partial<MenuCustomisation> | null | undefined,
): MenuCustomisation {
  const colours: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw?.colours ?? {})) {
    if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value))
      colours[key.slice(0, 80)] = value;
  }
  return {
    hidden: Array.isArray(raw?.hidden)
      ? [...new Set(raw.hidden.filter((h): h is string => typeof h === 'string'))].slice(0, 200)
      : [],
    colours,
  };
}

export function shortcutConflicts(
  bindings: Record<string, string>,
): { key: string; commands: string[] }[] {
  const byKey = new Map<string, string[]>();
  for (const [command, key] of Object.entries(bindings)) {
    if (!key) continue;
    byKey.set(key.toLowerCase(), [...(byKey.get(key.toLowerCase()) ?? []), command]);
  }
  return [...byKey.entries()]
    .filter(([, commands]) => commands.length > 1)
    .map(([key, commands]) => ({ key, commands: commands.sort() }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

/** `.kys` shortcut-set container (Dockflow JSON) + human summary export. */
export function exportShortcutSet(set: ShortcutSet): { kys: string; summary: string } {
  const bindings = { ...DEFAULT_SHORTCUTS, ...set.bindings };
  const summary = Object.entries(bindings)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([command, key]) => `${command}\t${key}`)
    .join('\n');
  return {
    kys: JSON.stringify({ format: 'dockflow-kys', version: 1, name: set.name, bindings }, null, 2),
    summary: `Shortcut set: ${set.name}\n\n${summary}\n`,
  };
}

export function importShortcutSet(content: string): ShortcutSet {
  const parsed = JSON.parse(content) as { name?: unknown | undefined; bindings?: unknown };
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.bindings !== 'object' ||
    !parsed.bindings
  ) {
    throw new Error('Not a shortcut set file');
  }
  const bindings: Record<string, string> = {};
  for (const [command, key] of Object.entries(parsed.bindings as Record<string, unknown>)) {
    if (typeof key === 'string' && key.length <= 40) bindings[command.slice(0, 80)] = key;
  }
  return {
    name:
      typeof parsed.name === 'string' && parsed.name.trim()
        ? parsed.name.trim().slice(0, 80)
        : 'Imported',
    bindings,
  };
}

// --- Preferences (§23) -----------------------------------------------------

export type PrefValue = boolean | number | string;
export type ImagePreferences = Record<string, Record<string, PrefValue>>;

export const DEFAULT_PREFERENCES: ImagePreferences = {
  general: {
    colourPicker: 'dockflow',
    hudPicker: true,
    imageInterpolation: 'bicubic-automatic',
    autoUpdateOpenDocuments: true,
    beepWhenDone: false,
    dynamicColourSliders: true,
    exportClipboard: true,
    useShiftKeyForToolSwitch: true,
    resizeImageDuringPlace: true,
    alwaysCreateSmartObjectsWhenPlacing: true,
    skipTransformWhenPlacing: false,
    legacyCompositing: false,
    resetPreferencesOnQuit: false,
  },
  interface: {
    colourTheme: 'dark-grey',
    canvasColour: '#282828',
    border: 'drop-shadow',
    uiFontSize: 'small',
    uiScaling: 100,
    autoCollapseIconicPanels: true,
    autoShowHiddenPanels: true,
    openDocumentsAsTabs: true,
    floatingDocumentWindowDocking: true,
    largeTabs: false,
    showTooltips: true,
    richTooltips: true,
    showMenuColours: true,
    language: 'en',
    fontPreviewSize: 'medium',
    missingGlyphProtection: true,
    typeLayerGlyphAlternates: true,
  },
  workspace: {
    autoHide: false,
    showStartWorkspace: true,
    recentFileListCount: 20,
    persistCloudDocuments: true,
  },
  tools: {
    doubleClickLayerMaskSelectAndMask: true,
    springLoadedKeysTimingMs: 200,
    animatedZoom: true,
    flickPanning: true,
    zoomWithScrollWheel: false,
    zoomResizesWindows: false,
    zoomClickedPointToCentre: false,
    scrubbyZoom: true,
    overscroll: true,
    useGestures: true,
    showTransformationValues: true,
    showReferencePoint: false,
    richCursors: true,
    preciseCursors: false,
  },
  historyCache: {
    historyStates: 50,
    cacheLevels: 4,
    cacheTileSizeKb: 1024,
    histogramCache: true,
  },
  fileHandling: {
    imagePreviews: 'always-save',
    fileExtensionCase: 'lowercase',
    saveInBackground: true,
    autoSaveRecoveryMinutes: 10,
    maximisePsdCompatibility: 'ask',
    recentFiles: 20,
    linkedSmartObjectUpdate: 'ask',
    cameraRawJpegTiffHandling: 'automatic',
    ignoreExifProfileTag: false,
    askBeforeSavingLayeredTiff: true,
    legacySaveAs: false,
    doNotAppendCopy: true,
  },
  performance: {
    memoryUsagePercent: 70,
    graphicsProcessor: true,
    drawingMode: 'advanced',
    useOpenClEquivalent: true,
    antiAliasGuidesPaths: true,
    scratchDisk: 'data',
  },
  cursors: {
    paintingCursors: 'normal-brush-tip',
    otherCursors: 'standard',
    brushPreviewColour: '#ff0000',
  },
  transparencyGamut: {
    gridSize: 'medium',
    gridColour1: '#ffffff',
    gridColour2: '#cccccc',
    gamutWarningColour: '#808080',
    gamutWarningOpacity: 100,
  },
  unitsRulers: {
    rulerUnits: 'pixels',
    typeUnits: 'points',
    columnWidthInches: 2.5,
    columnGutterInches: 0.167,
    pointPicaSize: 'postscript',
    newDocumentPrintResolution: 300,
    newDocumentScreenResolution: 72,
  },
  guidesGridSlices: {
    guideColour: '#00ffff',
    guideStyle: 'lines',
    gridColour: '#c8c8c8',
    gridStyle: 'lines',
    gridlineEveryPx: 25,
    subdivisions: 4,
    sliceNumbers: true,
  },
  plugins: {
    additionalFolder: '',
    extensionPanelsConnection: true,
    generatorEnabled: true,
    remoteConnections: false,
  },
  type: {
    smartQuotes: true,
    missingFontProtection: true,
    fontPreview: true,
    textEngine: 'latin',
    showFontNamesInEnglish: false,
  },
  threeD: {
    interactiveRendering: true,
    shadowQuality: 'medium',
    rayTracerQuality: 'medium',
  },
  technologyPreviews: {
    preserveDetailsUpscale: true,
    contentAwareCrop: true,
    neuralFilters: true,
    generativeFill: true,
  },
};

const NUMERIC_RANGES: Record<string, [number, number]> = {
  'interface.uiScaling': [50, 300],
  'workspace.recentFileListCount': [0, 100],
  'tools.springLoadedKeysTimingMs': [0, 2000],
  'historyCache.historyStates': [1, 1000],
  'historyCache.cacheLevels': [1, 8],
  'historyCache.cacheTileSizeKb': [128, 8192],
  'fileHandling.autoSaveRecoveryMinutes': [1, 60],
  'fileHandling.recentFiles': [0, 100],
  'performance.memoryUsagePercent': [10, 100],
  'transparencyGamut.gamutWarningOpacity': [0, 100],
  'unitsRulers.newDocumentPrintResolution': [1, 2400],
  'unitsRulers.newDocumentScreenResolution': [1, 2400],
  'guidesGridSlices.gridlineEveryPx': [1, 1000],
  'guidesGridSlices.subdivisions': [1, 100],
};

/** Merge stored preferences over defaults; unknown keys dropped, numbers clamped. */
export function normalizePreferences(raw: unknown): ImagePreferences {
  const source = (raw ?? {}) as Record<string, Record<string, unknown>>;
  const out: ImagePreferences = {};
  for (const [category, fields] of Object.entries(DEFAULT_PREFERENCES)) {
    out[category] = {};
    for (const [key, fallback] of Object.entries(fields)) {
      const value = source[category]?.[key];
      if (typeof fallback === 'boolean')
        out[category][key] = typeof value === 'boolean' ? value : fallback;
      else if (typeof fallback === 'number') {
        const range = NUMERIC_RANGES[`${category}.${key}`];
        const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
        out[category][key] = range ? Math.min(range[1], Math.max(range[0], num)) : num;
      } else {
        out[category][key] = typeof value === 'string' && value.length <= 200 ? value : fallback;
      }
    }
  }
  return out;
}

export function preferenceDiffs(
  prefs: ImagePreferences,
): { category: string; key: string; value: PrefValue }[] {
  const diffs: { category: string; key: string; value: PrefValue }[] = [];
  for (const [category, fields] of Object.entries(DEFAULT_PREFERENCES)) {
    for (const [key, fallback] of Object.entries(fields)) {
      if (prefs[category]?.[key] !== fallback)
        diffs.push({ category, key, value: prefs[category][key] });
    }
  }
  return diffs;
}

export function resetPreferences(prefs: ImagePreferences, category?: string): ImagePreferences {
  if (!category || !DEFAULT_PREFERENCES[category]) return normalizePreferences(null);
  return { ...prefs, [category]: { ...DEFAULT_PREFERENCES[category] } };
}

// --- Performance (§23) -----------------------------------------------------

export interface PerformanceEstimate {
  memoryBudgetBytes: number;
  documentBytes: number;
  historyBytes: number;
  scratchBytes: number;
  cachePyramid: { level: number; width: number; height: number; bytes: number }[];
  efficiencyPercent: number;
  gpuStatus: string;
}

export function performanceEstimate(input: {
  totalMemoryBytes: number;
  memoryUsagePercent: number;
  width: number;
  height: number;
  layerCount: number;
  historyStates: number;
  cacheLevels: number;
  graphicsProcessor: boolean;
}): PerformanceEstimate {
  const frame = Math.max(0, input.width) * Math.max(0, input.height) * 4;
  const documentBytes = frame * Math.max(1, input.layerCount);
  const historyBytes = frame * Math.max(0, input.historyStates);
  const cachePyramid = Array.from(
    { length: Math.min(8, Math.max(1, input.cacheLevels)) },
    (_, i) => {
      const width = Math.max(1, Math.floor(input.width / 2 ** i));
      const height = Math.max(1, Math.floor(input.height / 2 ** i));
      return { level: i + 1, width, height, bytes: width * height * 4 };
    },
  );
  const memoryBudgetBytes = Math.floor(
    (input.totalMemoryBytes * Math.min(100, Math.max(10, input.memoryUsagePercent))) / 100,
  );
  const working = documentBytes + historyBytes + cachePyramid.reduce((s, l) => s + l.bytes, 0);
  const scratchBytes = Math.max(0, working - memoryBudgetBytes);
  return {
    memoryBudgetBytes,
    documentBytes,
    historyBytes,
    scratchBytes,
    cachePyramid,
    efficiencyPercent:
      working === 0 ? 100 : Math.round(Math.min(100, (memoryBudgetBytes / working) * 100)),
    gpuStatus: input.graphicsProcessor
      ? 'WebGPU preview with server CPU compositing fallback'
      : 'CPU compositing (graphics processor disabled in preferences)',
  };
}

// --- Units, rulers, transparency (§23) -------------------------------------

export type ImageUnit = 'pixels' | 'inches' | 'cm' | 'mm' | 'points' | 'picas' | 'percent';

export function convertUnit(
  value: number,
  from: ImageUnit,
  to: ImageUnit,
  resolutionPpi = 72,
  documentPx = 1000,
): number {
  const ppi = Math.max(1, resolutionPpi);
  const toPx: Record<ImageUnit, number> = {
    pixels: 1,
    inches: ppi,
    cm: ppi / 2.54,
    mm: ppi / 25.4,
    points: ppi / 72,
    picas: ppi / 6,
    percent: documentPx / 100,
  };
  return (value * toPx[from]) / toPx[to];
}

export function rulerTicks(
  lengthPx: number,
  unit: ImageUnit,
  resolutionPpi = 72,
  maxTicks = 200,
): { px: number; label: string; major: boolean }[] {
  const total = convertUnit(lengthPx, 'pixels', unit, resolutionPpi, lengthPx);
  const rawStep = total / 20;
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(rawStep, 1e-9)));
  const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= rawStep) ?? magnitude * 10;
  const ticks: { px: number; label: string; major: boolean }[] = [];
  for (let v = 0, i = 0; v <= total + 1e-9 && ticks.length < maxTicks; v += step / 2, i++) {
    ticks.push({
      px: Math.round(convertUnit(v, unit, 'pixels', resolutionPpi, lengthPx)),
      label: i % 2 === 0 ? String(Math.round(v * 100) / 100) : '',
      major: i % 2 === 0,
    });
  }
  return ticks;
}

// --- Colour-blind proof simulation (§25) -----------------------------------

export type ColourVision = 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';

const VISION_MATRICES: Record<ColourVision, number[]> = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  achromatopsia: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
};

export function simulateColourVision(
  rgb: { r: number; g: number; b: number },
  vision: ColourVision,
): { r: number; g: number; b: number } {
  const m = VISION_MATRICES[vision];
  const clamp = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
  return {
    r: clamp(m[0] * rgb.r + m[1] * rgb.g + m[2] * rgb.b),
    g: clamp(m[3] * rgb.r + m[4] * rgb.g + m[5] * rgb.b),
    b: clamp(m[6] * rgb.r + m[7] * rgb.g + m[8] * rgb.b),
  };
}

// --- Home screen (§22) -----------------------------------------------------

export interface RecentDocument {
  id: string;
  name: string;
  width: number;
  height: number;
  updatedAt: string;
  layerCount: number;
}

export function homeRecent(docs: RecentDocument[], limit: number, query = ''): RecentDocument[] {
  const q = query.trim().toLowerCase();
  return docs
    .filter((d) => !q || d.name.toLowerCase().includes(q))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, Math.max(0, Math.min(100, limit)));
}

export const HOME_TUTORIALS = [
  { id: 'get-started', title: 'Get started with the Image panel', minutes: 5 },
  { id: 'layers-masks', title: 'Layers, masks and clipping', minutes: 8 },
  { id: 'camera-raw', title: 'Develop with Camera Raw', minutes: 10 },
  { id: 'generative', title: 'Generative fill and sky replacement', minutes: 6 },
  { id: 'actions', title: 'Automate with actions and scripts', minutes: 7 },
] as const;

// --- Whole state -----------------------------------------------------------

export function defaultWorkspaceState(): WorkspaceState {
  return {
    activeWorkspaceId: 'essentials',
    customWorkspaces: [],
    builtinOverrides: {},
    locked: false,
    presentationMode: false,
    touchWorkspace: false,
    menuCustomisation: { hidden: [], colours: {} },
    shortcutSet: { name: 'Dockflow Defaults', bindings: { ...DEFAULT_SHORTCUTS } },
    preferences: normalizePreferences(null),
  };
}

export function normalizeWorkspaceState(
  raw: Partial<WorkspaceState> | null | undefined,
): WorkspaceState {
  const fallback = defaultWorkspaceState();
  if (!raw || typeof raw !== 'object') return fallback;
  const customWorkspaces = Array.isArray(raw.customWorkspaces)
    ? raw.customWorkspaces.slice(0, 50).map((w) => normalizeWorkspace({ ...w, builtin: false }))
    : [];
  const builtinOverrides: Record<string, string[]> = {};
  for (const [id, panels] of Object.entries(raw.builtinOverrides ?? {})) {
    if (BUILTIN_WORKSPACES.some((b) => b.id === id)) builtinOverrides[id] = cleanPanels(panels);
  }
  const known = new Set([
    ...BUILTIN_WORKSPACES.map((b) => b.id),
    ...customWorkspaces.map((w) => w.id),
  ]);
  const bindings: Record<string, string> = {};
  for (const [command, key] of Object.entries(raw.shortcutSet?.bindings ?? {})) {
    if (typeof key === 'string' && key.length <= 40) bindings[command.slice(0, 80)] = key;
  }
  return {
    activeWorkspaceId:
      typeof raw.activeWorkspaceId === 'string' && known.has(raw.activeWorkspaceId)
        ? raw.activeWorkspaceId
        : 'essentials',
    customWorkspaces,
    builtinOverrides,
    locked: raw.locked === true,
    presentationMode: raw.presentationMode === true,
    touchWorkspace: raw.touchWorkspace === true,
    menuCustomisation: normalizeMenuCustomisation(raw.menuCustomisation),
    shortcutSet: {
      name:
        typeof raw.shortcutSet?.name === 'string' && raw.shortcutSet.name.trim()
          ? raw.shortcutSet.name.trim().slice(0, 80)
          : fallback.shortcutSet.name,
      bindings: Object.keys(bindings).length ? bindings : { ...DEFAULT_SHORTCUTS },
    },
    preferences: normalizePreferences(raw.preferences),
  };
}

/** Canvas surround colour from preferences (stock #282828). */
export function resolveImageCanvasColour(prefs: ImagePreferences | undefined): string {
  const value = prefs?.interface?.canvasColour;
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '#282828';
}

/**
 * Wheel-zoom gate: Ctrl/Cmd+wheel always zooms (stock); plain wheel
 * zooms only when `tools.zoomWithScrollWheel` is on.
 */
export function imageWheelZooms(
  prefs: ImagePreferences | undefined,
  event: { ctrlKey: boolean; metaKey: boolean },
): boolean {
  if (event.ctrlKey || event.metaKey) return true;
  return prefs?.tools?.zoomWithScrollWheel === true;
}

/* settings-dead-b2: interface/tools/transparency preferences wired. */

const prefBool = (prefs: ImagePreferences | undefined, cat: string, key: string, fallback: boolean) =>
  typeof prefs?.[cat]?.[key] === 'boolean' ? (prefs[cat][key] as boolean) : fallback;
const prefBool = (
  prefs: ImagePreferences | undefined,
  cat: string,
  key: string,
  fallback: boolean,
) => (typeof prefs?.[cat]?.[key] === 'boolean' ? (prefs[cat][key] as boolean) : fallback);

/** Root font scaling from uiScaling (stock 100%) × uiFontSize (stock small). */
export function imageUiFontScale(prefs: ImagePreferences | undefined): number {
  const scaling = prefs?.interface?.uiScaling;
  const base = typeof scaling === 'number' && scaling > 0 ? scaling / 100 : 1;
  const size = prefs?.interface?.uiFontSize;
  return base * (size === 'large' ? 1.25 : size === 'medium' ? 1.125 : 1);
}

export function imageShowTooltips(prefs: ImagePreferences | undefined): boolean {
  return prefBool(prefs, 'interface', 'showTooltips', true);
}

/** Canvas cursor: hand grabs; precise/rich cursor prefs shape the rest. */
export function imageCanvasCursor(
  prefs: ImagePreferences | undefined,
  tool: string,
): string {
export function imageCanvasCursor(prefs: ImagePreferences | undefined, tool: string): string {
  if (tool === 'hand') return 'grab';
  if (prefBool(prefs, 'tools', 'preciseCursors', false)) return 'crosshair';
  return prefBool(prefs, 'tools', 'richCursors', true) ? 'crosshair' : 'default';
}

/** Wheel zoom factor: scrubby+animated = proportional, else fixed step. */
export function imageZoomFactor(prefs: ImagePreferences | undefined, deltaY: number): number {
  const scrubby = prefBool(prefs, 'tools', 'scrubbyZoom', true);
  const animated = prefBool(prefs, 'tools', 'animatedZoom', true);
  return scrubby && animated ? Math.exp(-deltaY / 240) : deltaY < 0 ? 1.1 : 0.9;
}

/** Pan clamp when overscroll is off (stock on = free pan). */
export function imageClampPan(
  prefs: ImagePreferences | undefined,
  pan: { panX: number; panY: number },
  limit: number,
): { panX: number; panY: number } {
  if (prefBool(prefs, 'tools', 'overscroll', true)) return pan;
  const clamp = (v: number) => Math.min(limit, Math.max(-limit, v));
  return { panX: clamp(pan.panX), panY: clamp(pan.panY) };
}

/**
 * Transparency checker: divisions + colours. Catalogue defaults
 * (#ffffff/#cccccc, medium) keep the stock shader greys exactly.
 */
export function imageChecker(prefs: ImagePreferences | undefined): {
  divisions: number;
  colour1: [number, number, number];
  colour2: [number, number, number];
} {
  const hex = (value: unknown, stock: [number, number, number]): [number, number, number] =>
    typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
      ? [
          parseInt(value.slice(1, 3), 16) / 255,
          parseInt(value.slice(3, 5), 16) / 255,
          parseInt(value.slice(5, 7), 16) / 255,
        ]
      : stock;
  const c1 = prefs?.transparencyGamut?.gridColour1;
  const c2 = prefs?.transparencyGamut?.gridColour2;
  const size = prefs?.transparencyGamut?.gridSize;
  return {
    divisions: size === 'none' ? 0 : size === 'small' ? 64 : size === 'large' ? 16 : 32,
    colour1: c1 === '#ffffff' || c1 === undefined ? [0.85, 0.85, 0.85] : hex(c1, [0.85, 0.85, 0.85]),
    colour2: c2 === '#cccccc' || c2 === undefined ? [0.65, 0.65, 0.65] : hex(c2, [0.65, 0.65, 0.65]),
    colour1:
      c1 === '#ffffff' || c1 === undefined ? [0.85, 0.85, 0.85] : hex(c1, [0.85, 0.85, 0.85]),
    colour2:
      c2 === '#cccccc' || c2 === undefined ? [0.65, 0.65, 0.65] : hex(c2, [0.65, 0.65, 0.65]),
  };
}

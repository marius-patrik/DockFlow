/** Part 1 of 2 — split from ../image-workspace.ts; entry re-exports all parts. */
import type { PartialUndefined } from '@dockflow/lib/omit-undefined';

export interface ImagePanelInfo {
  id: string;
  label: string;
  group: string;
}

export const panel = (id: string, label: string, group: string): ImagePanelInfo => ({
  id,
  label,
  group,
});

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

export const PANEL_IDS = new Set(IMAGE_PANELS.map((p) => p.id));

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

export const ws = (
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

export const cleanPanels = (value: unknown): string[] =>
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
  return (allWorkspaces(state).find((w) => w.id === state.activeWorkspaceId) ??
    BUILTIN_WORKSPACES[0])!;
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

export const NUMERIC_RANGES: Record<string, [number, number]> = {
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
        diffs.push({ category, key, value: prefs[category]?.[key] ?? fallback });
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

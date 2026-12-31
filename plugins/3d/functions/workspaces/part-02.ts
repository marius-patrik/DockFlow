/** Part 2 of 3 — split from ../workspaces.ts; entry re-exports all parts. */
import type {
  BlenderEditorArea,
  BlenderEditorType,
  BlenderObjectKind,
  BlenderSceneDocument,
  BlenderWorkspace,
  BlenderWorkspacePreferences,
  BlenderWorkspaces,
} from '../scene-types';
import type { SearchEntry } from './part-01';
import { SEARCH_CATALOGUE, THEME_PRESETS, WORKSPACES_CATALOGUE } from './part-01';

export const BUILTIN_LAYOUTS: [
  string,
  string,
  [BlenderEditorType, number, number, number, number][],
][] = [
  [
    'layout',
    'Layout',
    [
      ['viewport3d', 0, 0, 0.78, 0.92],
      ['outliner', 0.78, 0, 0.22, 0.4],
      ['properties', 0.78, 0.4, 0.22, 0.52],
      ['timeline', 0, 0.92, 1, 0.08],
    ],
  ],
  [
    'modelling',
    'Modelling',
    [
      ['viewport3d', 0, 0, 0.78, 1],
      ['outliner', 0.78, 0, 0.22, 0.4],
      ['properties', 0.78, 0.4, 0.22, 0.6],
    ],
  ],
  [
    'sculpting',
    'Sculpting',
    [
      ['viewport3d', 0, 0, 0.8, 1],
      ['properties', 0.8, 0, 0.2, 1],
    ],
  ],
  [
    'uv-editing',
    'UV Editing',
    [
      ['uv', 0, 0, 0.5, 1],
      ['viewport3d', 0.5, 0, 0.5, 1],
    ],
  ],
  [
    'texture-paint',
    'Texture Paint',
    [
      ['image', 0, 0, 0.5, 1],
      ['viewport3d', 0.5, 0, 0.5, 1],
    ],
  ],
  [
    'shading',
    'Shading',
    [
      ['viewport3d', 0, 0, 1, 0.55],
      ['shader', 0, 0.55, 0.78, 0.45],
      ['properties', 0.78, 0.55, 0.22, 0.45],
    ],
  ],
  [
    'animation',
    'Animation',
    [
      ['viewport3d', 0, 0, 0.7, 0.7],
      ['outliner', 0.7, 0, 0.3, 0.7],
      ['dopeSheet', 0, 0.7, 1, 0.3],
    ],
  ],
  [
    'rendering',
    'Rendering',
    [
      ['image', 0, 0, 0.78, 1],
      ['properties', 0.78, 0, 0.22, 1],
    ],
  ],
  [
    'compositing',
    'Compositing',
    [
      ['compositor', 0, 0, 0.78, 0.7],
      ['image', 0, 0.7, 0.78, 0.3],
      ['properties', 0.78, 0, 0.22, 1],
    ],
  ],
  [
    'geometry-nodes',
    'Geometry Nodes',
    [
      ['viewport3d', 0, 0, 1, 0.5],
      ['geometryNode', 0, 0.5, 0.78, 0.5],
      ['spreadsheet', 0.78, 0.5, 0.22, 0.5],
    ],
  ],
  [
    'scripting',
    'Scripting',
    [
      ['text', 0, 0, 0.5, 0.7],
      ['console', 0.5, 0, 0.5, 0.7],
      ['info', 0, 0.7, 1, 0.3],
    ],
  ],
  [
    '2d-animation',
    '2D Animation',
    [
      ['viewport3d', 0, 0, 0.78, 0.85],
      ['outliner', 0.78, 0, 0.22, 0.85],
      ['dopeSheet', 0, 0.85, 1, 0.15],
    ],
  ],
  [
    'motion-tracking',
    'Motion Tracking',
    [
      ['movieClip', 0, 0, 0.78, 0.85],
      ['properties', 0.78, 0, 0.22, 0.85],
      ['graph', 0, 0.85, 1, 0.15],
    ],
  ],
  [
    'masking',
    'Masking',
    [
      ['movieClip', 0, 0, 0.78, 1],
      ['properties', 0.78, 0, 0.22, 1],
    ],
  ],
  [
    'video-editing',
    'Video Editing',
    [
      ['sequencer', 0, 0, 1, 0.6],
      ['image', 0, 0.6, 0.6, 0.4],
      ['properties', 0.6, 0.6, 0.4, 0.4],
    ],
  ],
];

export let idCounter = 0;
export function workspacesId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export const str = (value: unknown): string => (typeof value === 'string' ? value : '');
export const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;
export const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
export const HEX = /^#[0-9a-fA-F]{6}$/;

export function defaultRegions(): BlenderEditorArea['regions'] {
  return {
    header: { collapsed: false, side: 'top' },
    toolShelf: { collapsed: false, side: 'left' },
    sidebar: { collapsed: true, side: 'right' },
    statusBar: { collapsed: false, side: 'bottom' },
  };
}

export function makeArea(
  type: BlenderEditorType,
  x: number,
  y: number,
  width: number,
  height: number,
  id?: string,
): BlenderEditorArea {
  return { id: id ?? workspacesId('area'), type, x, y, width, height, regions: defaultRegions() };
}

export function builtinWorkspaces(): BlenderWorkspace[] {
  return BUILTIN_LAYOUTS.map(([id, name, areas]) => {
    const built = areas.map(([type, x, y, w, h], i) =>
      makeArea(type, x, y, w, h, `${id}-area-${i + 1}`),
    );
    return {
      id,
      name,
      builtin: true,
      icon: id,
      areas: built,
      activeAreaId: built[0]?.id ?? '',
      pinScene: false,
      sceneName: '',
      addonFilter: [],
      propertiesTab: 'object',
    };
  });
}

/** Stock Blender UI font size (px). */
export const BLENDER_DEFAULT_FONT_SIZE_PX = 11;

export function defaultPreferences(): BlenderWorkspacePreferences {
  return {
    resolutionScale: 1,
    lineWidth: 1,
    showSplash: true,
    tooltips: true,
    pythonTooltips: false,
    developerExtras: false,
    themePreset: 'blenderDark',
    keymapPreset: 'blender',
    fontSize: BLENDER_DEFAULT_FONT_SIZE_PX,
    uiFont: 'Inter',
    monoFont: 'JetBrains Mono',
    hinting: 'slight',
    subpixel: true,
    input: { dragThreshold: 3, tabletPressure: true, emulateThreeButtonMouse: false },
    navigation: { orbitStyle: 'turntable', zoomToMouse: true, autoDepth: false },
    system: { memoryLimitMb: 4096, undoSteps: 32, computeDevice: 'cpu' },
    filePaths: { textures: '', fonts: '', sounds: '', scripts: '' },
    saveLoad: { compressFile: true, loadUi: true, autoSave: true, autoSaveMinutes: 2 },
    animation: { frameRate: 24, syncToAudio: false, defaultInterpolation: 'bezier' },
    editing: { globalUndo: true, greasePencilUndo: true, sculptUndo: true },
    viewport: { quality: 'high', showGizmos: true, textSize: 12 },
    lights: { studioLight: 'studio-city', matcap: 'matcap-clay' },
    colourManagement: { viewTransform: 'agx', look: 'none', exposure: 0, gamma: 1 },
  };
}

export function defaultWorkspaces(): BlenderWorkspaces {
  return {
    workspaces: builtinWorkspaces(),
    activeWorkspaceId: 'layout',
    preferences: defaultPreferences(),
    theme: { name: 'blenderDark', colors: { ...THEME_PRESETS.blenderDark } },
    studioLights: [
      { id: 'studio-city', name: 'City', kind: 'studio', builtin: true, dataUrl: '' },
      { id: 'studio-forest', name: 'Forest', kind: 'studio', builtin: true, dataUrl: '' },
      { id: 'studio-sunset', name: 'Sunset', kind: 'studio', builtin: true, dataUrl: '' },
      { id: 'matcap-clay', name: 'Clay', kind: 'matcap', builtin: true, dataUrl: '' },
      { id: 'matcap-metal', name: 'Metal', kind: 'matcap', builtin: true, dataUrl: '' },
      { id: 'matcap-pearl', name: 'Pearl', kind: 'matcap', builtin: true, dataUrl: '' },
    ],
    quickFavourites: { object: ['object.duplicate', 'transform.translate'] },
    favouritesMode: 'object',
    status: {
      dirty: false,
      saveState: 'saved',
      autosaveAt: 0,
      activeTool: 'select',
      jobLabel: '',
      jobProgress: 0,
    },
    history: { undo: [], redo: [] },
    panels: [],
    revision: 1,
    layoutVersion: 1,
    lastSavedAt: 0,
  };
}

export function normalizeArea(
  raw: Partial<BlenderEditorArea> | undefined,
  index: number,
): BlenderEditorArea {
  const type = (WORKSPACES_CATALOGUE.editorTypes as readonly string[]).includes(raw?.type ?? '')
    ? (raw?.type as BlenderEditorType)
    : 'viewport3d';
  const region = (
    value: Partial<BlenderEditorArea['regions']['header']> | undefined,
    fallback: BlenderEditorArea['regions']['header'],
  ) => ({
    collapsed: bool(value?.collapsed, fallback.collapsed),
    side: (['left', 'right', 'top', 'bottom'].includes(value?.side ?? '')
      ? value?.side
      : fallback.side) as BlenderEditorArea['regions']['header']['side'],
  });
  const defaults = defaultRegions();
  return {
    id: str(raw?.id) || `area-${index + 1}`,
    type,
    x: clamp(num(raw?.x, 0), 0, 0.99),
    y: clamp(num(raw?.y, 0), 0, 0.99),
    width: clamp(num(raw?.width, 1), 0.01, 1),
    height: clamp(num(raw?.height, 1), 0.01, 1),
    regions: {
      header: region(raw?.regions?.header, defaults.header),
      toolShelf: region(raw?.regions?.toolShelf, defaults.toolShelf),
      sidebar: region(raw?.regions?.sidebar, defaults.sidebar),
      statusBar: region(raw?.regions?.statusBar, defaults.statusBar),
    },
  };
}

export function normalizePreferences(
  raw: Partial<BlenderWorkspacePreferences> | undefined,
): BlenderWorkspacePreferences {
  const base = defaultPreferences();
  const prefs: BlenderWorkspacePreferences = {
    resolutionScale: clamp(num(raw?.resolutionScale, base.resolutionScale), 0.5, 4),
    lineWidth: clamp(num(raw?.lineWidth, base.lineWidth), 0.5, 4),
    showSplash: bool(raw?.showSplash, base.showSplash),
    tooltips: bool(raw?.tooltips, base.tooltips),
    pythonTooltips: bool(raw?.pythonTooltips, base.pythonTooltips),
    developerExtras: bool(raw?.developerExtras, base.developerExtras),
    themePreset: str(raw?.themePreset) || base.themePreset,
    keymapPreset: str(raw?.keymapPreset) || base.keymapPreset,
    fontSize: clamp(num(raw?.fontSize, base.fontSize), 8, 32),
    uiFont: str(raw?.uiFont).slice(0, 80) || base.uiFont,
    monoFont: str(raw?.monoFont).slice(0, 80) || base.monoFont,
    hinting: (['none', 'slight', 'full'].includes(raw?.hinting ?? '')
      ? raw?.hinting
      : base.hinting) as BlenderWorkspacePreferences['hinting'],
    subpixel: bool(raw?.subpixel, base.subpixel),
    input: {
      dragThreshold: clamp(num(raw?.input?.dragThreshold, base.input.dragThreshold), 0, 64),
      tabletPressure: bool(raw?.input?.tabletPressure, base.input.tabletPressure),
      emulateThreeButtonMouse: bool(
        raw?.input?.emulateThreeButtonMouse,
        base.input.emulateThreeButtonMouse,
      ),
    },
    navigation: {
      orbitStyle: raw?.navigation?.orbitStyle === 'trackball' ? 'trackball' : 'turntable',
      zoomToMouse: bool(raw?.navigation?.zoomToMouse, base.navigation.zoomToMouse),
      autoDepth: bool(raw?.navigation?.autoDepth, base.navigation.autoDepth),
    },
    system: {
      memoryLimitMb: clamp(num(raw?.system?.memoryLimitMb, base.system.memoryLimitMb), 256, 262144),
      undoSteps: Math.round(clamp(num(raw?.system?.undoSteps, base.system.undoSteps), 1, 256)),
      computeDevice: str(raw?.system?.computeDevice).slice(0, 40) || base.system.computeDevice,
    },
    filePaths: {
      textures: str(raw?.filePaths?.textures).slice(0, 500),
      fonts: str(raw?.filePaths?.fonts).slice(0, 500),
      sounds: str(raw?.filePaths?.sounds).slice(0, 500),
      scripts: str(raw?.filePaths?.scripts).slice(0, 500),
    },
    saveLoad: {
      compressFile: bool(raw?.saveLoad?.compressFile, base.saveLoad.compressFile),
      loadUi: bool(raw?.saveLoad?.loadUi, base.saveLoad.loadUi),
      autoSave: bool(raw?.saveLoad?.autoSave, base.saveLoad.autoSave),
      autoSaveMinutes: clamp(
        num(raw?.saveLoad?.autoSaveMinutes, base.saveLoad.autoSaveMinutes),
        0.5,
        120,
      ),
    },
    animation: {
      frameRate: clamp(num(raw?.animation?.frameRate, base.animation.frameRate), 1, 240),
      syncToAudio: bool(raw?.animation?.syncToAudio, base.animation.syncToAudio),
      defaultInterpolation:
        str(raw?.animation?.defaultInterpolation).slice(0, 40) ||
        base.animation.defaultInterpolation,
    },
    editing: {
      globalUndo: bool(raw?.editing?.globalUndo, base.editing.globalUndo),
      greasePencilUndo: bool(raw?.editing?.greasePencilUndo, base.editing.greasePencilUndo),
      sculptUndo: bool(raw?.editing?.sculptUndo, base.editing.sculptUndo),
    },
    viewport: {
      quality: str(raw?.viewport?.quality).slice(0, 40) || base.viewport.quality,
      showGizmos: bool(raw?.viewport?.showGizmos, base.viewport.showGizmos),
      textSize: clamp(num(raw?.viewport?.textSize, base.viewport.textSize), 8, 48),
    },
    lights: {
      studioLight: str(raw?.lights?.studioLight).slice(0, 100) || base.lights.studioLight,
      matcap: str(raw?.lights?.matcap).slice(0, 100) || base.lights.matcap,
    },
    colourManagement: {
      viewTransform:
        str(raw?.colourManagement?.viewTransform).slice(0, 40) ||
        base.colourManagement.viewTransform,
      look: str(raw?.colourManagement?.look).slice(0, 40) || base.colourManagement.look,
      exposure: clamp(num(raw?.colourManagement?.exposure, 0), -10, 10),
      gamma: clamp(num(raw?.colourManagement?.gamma, 1), 0.1, 4),
    },
  };
  return prefs;
}

export function normalizeWorkspaces(document: BlenderSceneDocument): BlenderWorkspaces {
  const raw = (document.workspaces ?? {}) as Partial<BlenderWorkspaces>;
  const base = defaultWorkspaces();
  const seen = new Set<string>();
  const workspaces = (
    Array.isArray(raw.workspaces) && raw.workspaces.length ? raw.workspaces : base.workspaces
  )
    .slice(0, 64)
    .map((entry, i) => {
      let id = str(entry?.id) || `workspace-${i + 1}`;
      while (seen.has(id)) id = `${id}-2`;
      seen.add(id);
      const areas = (
        Array.isArray(entry?.areas) && entry.areas.length
          ? entry.areas
          : [makeArea('viewport3d', 0, 0, 1, 1)]
      )
        .slice(0, 32)
        .map(normalizeArea);
      return {
        id,
        name: str(entry?.name).slice(0, 80) || `Workspace ${i + 1}`,
        builtin: entry?.builtin === true,
        icon: str(entry?.icon).slice(0, 40) || id,
        areas,
        activeAreaId: areas.some((a) => a.id === entry?.activeAreaId)
          ? (entry?.activeAreaId as string)
          : (areas[0]?.id ?? ''),
        pinScene: entry?.pinScene === true,
        sceneName: str(entry?.sceneName).slice(0, 120),
        addonFilter: (Array.isArray(entry?.addonFilter) ? entry.addonFilter : [])
          .filter((v): v is string => typeof v === 'string')
          .slice(0, 128),
        propertiesTab: (WORKSPACES_CATALOGUE.propertiesTabs as readonly string[]).includes(
          entry?.propertiesTab ?? '',
        )
          ? (entry?.propertiesTab as string)
          : 'object',
      } satisfies BlenderWorkspace;
    });
  const colors: Record<string, string> = { ...THEME_PRESETS.blenderDark };
  if (raw.theme?.colors && typeof raw.theme.colors === 'object') {
    for (const [key, value] of Object.entries(raw.theme.colors).slice(0, 128)) {
      if (typeof value === 'string' && HEX.test(value))
        colors[key.slice(0, 60)] = value.toLowerCase();
    }
  }
  const favourites: Record<string, string[]> = {};
  if (raw.quickFavourites && typeof raw.quickFavourites === 'object') {
    for (const [mode, list] of Object.entries(raw.quickFavourites).slice(0, 16)) {
      favourites[mode.slice(0, 40)] = (Array.isArray(list) ? list : [])
        .filter((v): v is string => typeof v === 'string')
        .slice(0, 64);
    }
  }
  const state: BlenderWorkspaces = {
    workspaces,
    activeWorkspaceId: workspaces.some((w) => w.id === raw.activeWorkspaceId)
      ? (raw.activeWorkspaceId as string)
      : (workspaces[0]?.id ?? 'layout'),
    preferences: normalizePreferences(raw.preferences),
    theme: { name: str(raw.theme?.name).slice(0, 60) || 'blenderDark', colors },
    studioLights: (Array.isArray(raw.studioLights) && raw.studioLights.length
      ? raw.studioLights
      : base.studioLights
    )
      .slice(0, 128)
      .map((entry, i) => ({
        id: str(entry?.id) || `light-${i + 1}`,
        name: str(entry?.name).slice(0, 80) || `Light ${i + 1}`,
        kind: entry?.kind === 'matcap' ? ('matcap' as const) : ('studio' as const),
        builtin: entry?.builtin === true,
        dataUrl: str(entry?.dataUrl).slice(0, 2_000_000),
      })),
    quickFavourites: Object.keys(favourites).length ? favourites : base.quickFavourites,
    favouritesMode: str(raw.favouritesMode).slice(0, 40) || 'object',
    status: {
      dirty: raw.status?.dirty === true,
      saveState: (['saved', 'unsaved', 'autosaved'].includes(raw.status?.saveState ?? '')
        ? raw.status?.saveState
        : 'saved') as BlenderWorkspaces['status']['saveState'],
      autosaveAt: num(raw.status?.autosaveAt, 0),
      activeTool: str(raw.status?.activeTool).slice(0, 60) || 'select',
      jobLabel: str(raw.status?.jobLabel).slice(0, 120),
      jobProgress: clamp(num(raw.status?.jobProgress, 0), 0, 1),
    },
    history: {
      undo: (Array.isArray(raw.history?.undo) ? raw.history.undo : [])
        .filter((v): v is string => typeof v === 'string')
        .slice(-256),
      redo: (Array.isArray(raw.history?.redo) ? raw.history.redo : [])
        .filter((v): v is string => typeof v === 'string')
        .slice(-256),
    },
    panels: (Array.isArray(raw.panels) ? raw.panels : []).slice(0, 64).map((entry, i) => ({
      id: str(entry?.id) || `panel-${i + 1}`,
      editorType: (WORKSPACES_CATALOGUE.editorTypes as readonly string[]).includes(
        entry?.editorType ?? '',
      )
        ? (entry?.editorType as BlenderEditorType)
        : 'viewport3d',
      revision: Math.max(0, Math.round(num(entry?.revision, 0))),
      lastSeenAt: num(entry?.lastSeenAt, 0),
    })),
    revision: Math.max(1, Math.round(num(raw.revision, 1))),
    layoutVersion: Math.max(1, Math.round(num(raw.layoutVersion, 1))),
    lastSavedAt: num(raw.lastSavedAt, 0),
  };
  document.workspaces = state;
  return state;
}

export function activeWorkspace(state: BlenderWorkspaces): BlenderWorkspace {
  return (
    state.workspaces.find((w) => w.id === state.activeWorkspaceId) ??
    (state.workspaces[0] as BlenderWorkspace)
  );
}

/** Properties tabs visible for an object kind (context-sensitive). */
export function propertiesTabsFor(kind: BlenderObjectKind | undefined): string[] {
  const base = ['tool', 'render', 'output', 'viewLayer', 'scene', 'world', 'object'];
  if (!kind) return base;
  if (kind === 'camera' || kind === 'light' || kind === 'speaker' || kind === 'empty') {
    return [...base, 'constraints', 'data'];
  }
  return [
    ...base,
    'modifiers',
    'particles',
    'physics',
    'constraints',
    'data',
    'material',
    'texture',
  ];
}

/** Fuzzy subsequence score; -1 when the query does not match. */
export function fuzzyScore(query: string, target: string): number {
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  if (!q) return 0;
  let score = 0;
  let ti = 0;
  let streak = 0;
  for (const ch of q) {
    let found = -1;
    for (let i = ti; i < t.length; i += 1) {
      if (t[i] === ch) {
        found = i;
        break;
      }
    }
    if (found === -1) return -1;
    streak = found === ti && ti > 0 ? streak + 1 : 0;
    score += 1 + streak * 2 + (found === 0 || t[found - 1] === ' ' ? 3 : 0);
    ti = found + 1;
  }
  return score;
}

export function searchMenus(
  query: string,
  kind?: 'operator' | 'menu' | 'node',
): (SearchEntry & { score: number })[] {
  return SEARCH_CATALOGUE.filter((entry) => !kind || entry.kind === kind)
    .map((entry) => ({
      ...entry,
      score: Math.max(fuzzyScore(query, entry.label), fuzzyScore(query, entry.id)),
    }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, 20);
}

export function tooltipFor(
  state: BlenderWorkspaces,
  id: string,
): { label: string; description: string; shortcut: string; python: string } | null {
  if (!state.preferences.tooltips) return null;
  const entry = SEARCH_CATALOGUE.find((candidate) => candidate.id === id);
  if (!entry) return null;
  return {
    label: entry.label,
    description: entry.description,
    shortcut: entry.shortcut,
    python:
      state.preferences.pythonTooltips || state.preferences.developerExtras ? entry.python : '',
  };
}

export function exportTheme(state: BlenderWorkspaces, format: 'json' | 'xml'): string {
  if (format === 'json') {
    return JSON.stringify({ name: state.theme.name, colors: state.theme.colors }, null, 2);
  }
  const rows = Object.entries(state.theme.colors)
    .map(([key, value]) => `  <color key="${key}" value="${value}"/>`)
    .join('\n');
  return `<theme name="${state.theme.name}">\n${rows}\n</theme>`;
}

export function importTheme(
  state: BlenderWorkspaces,
  source: string,
): { ok: boolean; errors: string[]; applied: number } {
  const errors: string[] = [];
  let colors: Record<string, string> = {};
  let name = 'custom';
  const trimmed = source.trim();
  try {
    if (trimmed.startsWith('<')) {
      name = /<theme[^>]*name="([^"]+)"/.exec(trimmed)?.[1] ?? 'custom';
      for (const match of trimmed.matchAll(/<color\s+key="([^"]+)"\s+value="([^"]+)"\s*\/>/g)) {
        if (match[1] && match[2]) colors[match[1]] = match[2];
      }
      if (!Object.keys(colors).length) errors.push('no <color> entries found');
    } else {
      const parsed = JSON.parse(trimmed) as { name?: unknown; colors?: unknown };
      name = str(parsed.name) || 'custom';
      if (parsed.colors && typeof parsed.colors === 'object') {
        colors = parsed.colors as Record<string, string>;
      } else {
        errors.push('missing colors object');
      }
    }
  } catch {
    errors.push('theme source is not valid JSON or XML');
  }
  let applied = 0;
  for (const [key, value] of Object.entries(colors).slice(0, 128)) {
    if (typeof value === 'string' && HEX.test(value)) {
      state.theme.colors[key.slice(0, 60)] = value.toLowerCase();
      applied += 1;
    } else {
      errors.push(`invalid colour for ${key}`);
    }
  }
  if (applied > 0) state.theme.name = name.slice(0, 60);
  return { ok: applied > 0 && errors.length === 0, errors, applied };
}

export function applyThemePreset(state: BlenderWorkspaces, preset: string): boolean {
  const colors = THEME_PRESETS[preset];
  if (!colors) return false;
  state.theme = { name: preset, colors: { ...colors } };
  state.preferences.themePreset = preset;
  return true;
}

import {
  BUILTIN_WORKSPACES,
  cleanPanels,
  DEFAULT_SHORTCUTS,
  type ImagePreferences,
  normalizeMenuCustomisation,
  normalizePreferences,
  normalizeWorkspace,
  type PerformanceEstimate,
  type WorkspaceState,
} from '@dockflow/lib/image/image-workspace/part-01';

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

export const VISION_MATRICES: Record<ColourVision, number[]> = {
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
    r: clamp((m[0] ?? 0) * rgb.r + (m[1] ?? 0) * rgb.g + (m[2] ?? 0) * rgb.b),
    g: clamp((m[3] ?? 0) * rgb.r + (m[4] ?? 0) * rgb.g + (m[5] ?? 0) * rgb.b),
    b: clamp((m[6] ?? 0) * rgb.r + (m[7] ?? 0) * rgb.g + (m[8] ?? 0) * rgb.b),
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

export const prefBool = (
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
    colour1:
      c1 === '#ffffff' || c1 === undefined ? [0.85, 0.85, 0.85] : hex(c1, [0.85, 0.85, 0.85]),
    colour2:
      c2 === '#cccccc' || c2 === undefined ? [0.65, 0.65, 0.65] : hex(c2, [0.65, 0.65, 0.65]),
  };
}

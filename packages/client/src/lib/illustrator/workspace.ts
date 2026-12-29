import type { VectorNode } from './model';

/**
 * Workspaces, customisation & keyboard engine (parity §23/§24,
 * slice 9). Pure data + operations: workspace presets, custom
 * workspaces/toolbars, the Illustrator default shortcut set with
 * rebind/conflict detection and set export/import, preferences
 * schema with defaults, contextual Properties/Control contents, and
 * screen-reader announcement text. Persistence is the panel's
 * localStorage + Postgres settings path (data everywhere).
 */

export interface WorkspacePreset {
  id: string;
  label: string;
  sidebarTabs: string[];
  tools: 'basic' | 'advanced';
  toolbarColumns: 1 | 2;
  touch: boolean;
}

export const WORKSPACE_PRESETS: [WorkspacePreset, ...WorkspacePreset[]] = [
  {
    id: 'essentials',
    label: 'Essentials',
    sidebarTabs: ['appearance', 'layers', 'swatches', 'styles'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: false,
  },
  {
    id: 'essentials-classic',
    label: 'Essentials Classic',
    sidebarTabs: ['layers', 'appearance', 'swatches', 'type', 'brushes', 'symbols'],
    tools: 'advanced',
    toolbarColumns: 2,
    touch: false,
  },
  {
    id: 'layout',
    label: 'Layout',
    sidebarTabs: ['layers', 'type', 'appearance', 'styles'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: false,
  },
  {
    id: 'painting',
    label: 'Painting',
    sidebarTabs: ['brushes', 'swatches', 'appearance', 'transparency'],
    tools: 'advanced',
    toolbarColumns: 2,
    touch: false,
  },
  {
    id: 'printing-proofing',
    label: 'Printing and Proofing',
    sidebarTabs: ['prepress', 'swatches', 'appearance', 'layers'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: false,
  },
  {
    id: 'tracing',
    label: 'Tracing',
    sidebarTabs: ['data', 'layers', 'appearance'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: false,
  },
  {
    id: 'typography',
    label: 'Typography',
    sidebarTabs: ['type', 'styles', 'appearance', 'layers'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: false,
  },
  {
    id: 'web',
    label: 'Web',
    sidebarTabs: ['export', 'layers', 'appearance', 'swatches'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: false,
  },
  {
    id: 'touch',
    label: 'Touch',
    sidebarTabs: ['appearance', 'layers', 'brushes'],
    tools: 'basic',
    toolbarColumns: 1,
    touch: true,
  },
];

export interface CustomWorkspace extends WorkspacePreset {
  custom: true;
  shortcuts: Record<string, string>;
  customToolbar: string[];
}

export function saveCustomWorkspace(
  workspaces: CustomWorkspace[],
  preset: WorkspacePreset,
  name: string,
  shortcuts: Record<string, string>,
  customToolbar: string[],
): CustomWorkspace[] {
  const id = `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const entry: CustomWorkspace = {
    ...preset,
    id,
    label: name,
    custom: true,
    shortcuts,
    customToolbar,
  };
  return [...workspaces.filter((w) => w.id !== id), entry];
}

export const deleteCustomWorkspace = (
  workspaces: CustomWorkspace[],
  id: string,
): CustomWorkspace[] => workspaces.filter((w) => w.id !== id);

/** Reset returns the preset a custom workspace was derived from. */
export function resetWorkspace(id: string): WorkspacePreset {
  return WORKSPACE_PRESETS.find((w) => w.id === id) ?? WORKSPACE_PRESETS[0];
}

export type PanelDockState = 'docked' | 'floating' | 'collapsed-icons';

export function cyclePanelDockState(state: PanelDockState): PanelDockState {
  return state === 'docked' ? 'floating' : state === 'floating' ? 'collapsed-icons' : 'docked';
}

/** Custom toolbar editing: add/remove/reorder tool ids. */
export function editCustomToolbar(
  toolbar: string[],
  op: { add?: string; remove?: string | undefined; move?: { id: string; to: number } },
): string[] {
  let next = [...toolbar];
  if (op.add && !next.includes(op.add)) next.push(op.add);
  if (op.remove) next = next.filter((id) => id !== op.remove);
  if (op.move) {
    next = next.filter((id) => id !== op.move?.id);
    next.splice(Math.max(0, Math.min(next.length, op.move.to)), 0, op.move.id);
  }
  return next;
}

/** Illustrator default shortcut set (tools + headline commands). */
export const DEFAULT_SHORTCUTS: Record<string, string> = {
  'tool.selection': 'v',
  'tool.direct-selection': 'a',
  'tool.magic-wand': 'y',
  'tool.lasso': 'q',
  'tool.pen': 'p',
  'tool.add-anchor': '=',
  'tool.delete-anchor': '-',
  'tool.anchor': 'shift+c',
  'tool.curvature': 'shift+~',
  'tool.type': 't',
  'tool.type-on-path': 'shift+t',
  'tool.line': '\\',
  'tool.rectangle': 'm',
  'tool.ellipse': 'l',
  'tool.paintbrush': 'b',
  'tool.pencil': 'n',
  'tool.shaper': 'shift+n',
  'tool.blob-brush': 'shift+b',
  'tool.eraser': 'shift+e',
  'tool.scissors': 'c',
  'tool.knife': 'k',
  'tool.rotate': 'r',
  'tool.reflect': 'o',
  'tool.scale': 's',
  'tool.width': 'shift+w',
  'tool.warp': 'shift+r',
  'tool.free-transform': 'e',
  'tool.shape-builder': 'shift+m',
  'tool.perspective-grid': 'shift+p',
  'tool.perspective-selection': 'shift+v',
  'tool.mesh': 'u',
  'tool.gradient': 'g',
  'tool.eyedropper': 'i',
  'tool.blend': 'w',
  'tool.symbol-sprayer': 'shift+s',
  'tool.artboard': 'shift+o',
  'tool.slice': 'shift+k',
  'tool.hand': 'h',
  'tool.zoom': 'z',
  'command.swap-fill-stroke': 'x',
  'command.default-fill-stroke': 'd',
  'command.no-fill': '/',
  'command.group': 'mod+g',
  'command.ungroup': 'mod+shift+g',
  'command.clipping-mask': 'mod+7',
  'command.undo': 'mod+z',
  'command.redo': 'mod+shift+z',
  'command.copy': 'mod+c',
  'command.paste': 'mod+v',
  'command.paste-in-front': 'mod+f',
  'command.paste-in-back': 'mod+b',
  'command.save': 'mod+s',
  'command.export-screens': 'mod+alt+e',
};

export interface ShortcutConflict {
  key: string;
  commands: string[];
}

export function findShortcutConflicts(shortcuts: Record<string, string>): ShortcutConflict[] {
  const byKey = new Map<string, string[]>();
  for (const [command, key] of Object.entries(shortcuts)) {
    if (!key) continue;
    byKey.set(key.toLowerCase(), [...(byKey.get(key.toLowerCase()) ?? []), command]);
  }
  return [...byKey.entries()]
    .filter(([, commands]) => commands.length > 1)
    .map(([key, commands]) => ({ key, commands }));
}

export function rebindShortcut(
  shortcuts: Record<string, string>,
  command: string,
  key: string,
): { shortcuts: Record<string, string>; conflicts: ShortcutConflict[] } {
  const next = { ...shortcuts, [command]: key.toLowerCase() };
  return { shortcuts: next, conflicts: findShortcutConflicts(next) };
}

export const exportShortcutSet = (shortcuts: Record<string, string>): string =>
  JSON.stringify({ kind: 'dockflow-vector-shortcuts', version: 1, shortcuts }, null, 2);

export function importShortcutSet(json: string): Record<string, string> {
  const parsed = JSON.parse(json) as { shortcuts?: Record<string, unknown> };
  const out: Record<string, string> = { ...DEFAULT_SHORTCUTS };
  for (const [command, key] of Object.entries(parsed.shortcuts ?? {})) {
    if (typeof key === 'string' && command in DEFAULT_SHORTCUTS) out[command] = key.toLowerCase();
  }
  return out;
}

/** Single-key tool switching is suppressed while typing. */
export function shouldSuppressSingleKey(target: {
  tagName?: string;
  isContentEditable?: boolean;
}): boolean {
  return (
    target.isContentEditable === true ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName ?? '')
  );
}

export interface VectorPreferences {
  general: {
    keyboardIncrement: number;
    constrainAngle: number;
    cornerRadius: number;
    toolTips: boolean;
    richToolTips: boolean;
    antiAliasedArtwork: boolean;
    preciseCursors: boolean;
    transformPatternTiles: boolean;
    scaleStrokes: boolean;
    usePreviewBounds: boolean;
  };
  selectionAnchor: {
    tolerance: number;
    anchorSize: number;
    handleSize: number;
    highlightOnHover: boolean;
    showHandles: boolean;
    anchorStyle: 'square' | 'round';
    handleStyle: 'square' | 'round';
    anchorColor: string;
  };
  type: {
    sizeIncrement: number;
    leadingIncrement: number;
    baselineShiftIncrement: number;
    trackingIncrement: number;
    greekingBelow: number;
    fontPreviewSize: number;
    missingGlyphProtection: boolean;
    selectTypeByPath: boolean;
  };
  units: {
    general: 'pt' | 'mm' | 'cm' | 'in' | 'px';
    stroke: 'pt' | 'mm' | 'px';
    type: 'pt' | 'px';
    eastAsian: 'q' | 'h' | 'pt';
  };
  guidesGrid: {
    guideColor: string;
    guideStyle: 'lines' | 'dots';
    gridlineEvery: number;
    subdivisions: number;
    gridsInBack: boolean;
    smartGuides: boolean;
    smartGuideLabels: boolean;
    constructionGuides: boolean;
    objectHighlighting: boolean;
    spacingGuides: boolean;
    smartGuideColor: string;
    transformToolGuides: boolean;
    anchorPathLabels: boolean;
    measurementLabels: boolean;
    glyphGuides: boolean;
  };
  userInterface: {
    brightness: 'dark' | 'medium-dark' | 'medium-light' | 'light';
    canvasColor: string;
    autoCollapsePanels: boolean;
    touchWorkspace: boolean;
  };
  performance: {
    gpuPreview: boolean;
    animatedZoom: boolean;
    realTimeDrawing: boolean;
    historyStates: number;
  };
  fileHandling: {
    pdfCompatibility: boolean;
    updateLinkedFiles: 'ask' | 'always' | 'never';
    clipboardFormat: 'aicb' | 'svg' | 'pdf';
    copyAsSvg: boolean;
  };
  appearanceOfBlack: {
    display: 'accurate' | 'rich';
    export: 'accurate' | 'rich';
  };
  accessibility: {
    highContrastUi: boolean;
    guideColorCvd: string;
    selectionColorCvd: string;
    announceSelection: boolean;
  };
  slices: { showNumbers: boolean; lineColor: string };
  hyphens: { language: string; hyphenate: boolean };
  scratch: { storageQuotaMb: number; pluginsFolder: string };
}

export function defaultVectorPreferences(): VectorPreferences {
  return {
    general: {
      keyboardIncrement: 1,
      constrainAngle: 0,
      cornerRadius: 9,
      toolTips: true,
      richToolTips: true,
      antiAliasedArtwork: true,
      preciseCursors: false,
      transformPatternTiles: true,
      scaleStrokes: true,
      usePreviewBounds: false,
    },
    selectionAnchor: {
      tolerance: 3,
      anchorSize: 3,
      handleSize: 3,
      highlightOnHover: true,
      showHandles: true,
      anchorStyle: 'square',
      handleStyle: 'round',
      anchorColor: '#1971c2',
    },
    type: {
      sizeIncrement: 1,
      leadingIncrement: 2,
      baselineShiftIncrement: 2,
      trackingIncrement: 20,
      greekingBelow: 6,
      fontPreviewSize: 24,
      missingGlyphProtection: true,
      selectTypeByPath: true,
    },
    units: { general: 'pt', stroke: 'pt', type: 'pt', eastAsian: 'q' },
    guidesGrid: {
      guideColor: '#4dabf7',
      guideStyle: 'lines',
      gridlineEvery: 36,
      subdivisions: 4,
      gridsInBack: true,
      smartGuides: true,
      smartGuideLabels: true,
      constructionGuides: true,
      objectHighlighting: true,
      spacingGuides: true,
      smartGuideColor: '#e64980',
      transformToolGuides: true,
      anchorPathLabels: true,
      measurementLabels: true,
      glyphGuides: false,
    },
    userInterface: {
      brightness: 'dark',
      canvasColor: '#2b2b2e',
      autoCollapsePanels: false,
      touchWorkspace: false,
    },
    performance: {
      gpuPreview: true,
      animatedZoom: true,
      realTimeDrawing: true,
      historyStates: 100,
    },
    fileHandling: {
      pdfCompatibility: true,
      updateLinkedFiles: 'ask',
      clipboardFormat: 'svg',
      copyAsSvg: true,
    },
    appearanceOfBlack: { display: 'rich', export: 'accurate' },
    accessibility: {
      highContrastUi: false,
      guideColorCvd: '#f08c00',
      selectionColorCvd: '#1971c2',
      announceSelection: true,
    },
    slices: { showNumbers: true, lineColor: '#e03131' },
    hyphens: { language: 'en-GB', hyphenate: true },
    scratch: { storageQuotaMb: 2048, pluginsFolder: '' },
  };
}

/** Merge stored preferences over defaults, section by section. */
export function normalizeVectorPreferences(input: unknown): VectorPreferences {
  const defaults = defaultVectorPreferences();
  if (!input || typeof input !== 'object') return defaults;
  const raw = input as Record<string, unknown>;
  const out = structuredClone(defaults) as unknown as Record<string, Record<string, unknown>>;
  for (const [section, fields] of Object.entries(defaults)) {
    const rawSection = raw[section];
    if (!rawSection || typeof rawSection !== 'object') continue;
    for (const [key, fallback] of Object.entries(fields as Record<string, unknown>)) {
      const value = (rawSection as Record<string, unknown>)[key];
      if (typeof value !== typeof fallback) continue;
      if (typeof value === 'number' && !Number.isFinite(value)) continue;
      if (typeof value === 'string' && typeof fallback === 'string' && fallback.startsWith('#')) {
        if (!/^#[0-9a-f]{6}$/i.test(value)) continue;
      }
      const outSection = out[section];
      if (outSection) outSection[key] = value;
    }
  }
  return out as unknown as VectorPreferences;
}

/** Properties panel contextual sections per object type (§23). */
export function propertiesSectionsFor(node: VectorNode | null): string[] {
  if (!node) return ['document', 'artboards', 'rulers-guides'];
  const common = ['transform', 'appearance', 'align'];
  switch (node.kind) {
    case 'text':
      return ['character', 'paragraph', ...common, 'type-on-path'];
    case 'image':
      return ['image', 'links', 'trace', ...common];
    case 'symbol':
      return ['symbol', 'symbolism', ...common];
    case 'group':
      return ['group', 'envelope-blend-repeat', 'masks', ...common];
    case 'shape':
      return ['shape', ...common, 'pathfinder'];
    default:
      return ['path', ...common, 'pathfinder'];
  }
}

/** Control panel (options bar) contents per tool/selection (§23). */
export function controlPanelContents(tool: string, selectionCount: number): string[] {
  const base = ['fill', 'stroke', 'stroke-weight', 'opacity'];
  if (tool === 'text' || tool === 'type-path') return ['font', 'font-size', 'align', ...base];
  if (tool === 'paintbrush' || tool === 'pencil') return ['brush', 'fidelity', ...base];
  if (selectionCount > 1) return [...base, 'align', 'distribute', 'pathfinder'];
  if (selectionCount === 1) return [...base, 'transform', 'arrange', 'effects'];
  return ['document-setup', 'preferences', 'artboards'];
}

/** Screen-reader announcement text (selection/tool/colour/transform). */
export function announcementText(
  event:
    | { type: 'selection'; name: string; kind: string }
    | { type: 'tool'; label: string }
    | { type: 'colour'; label: string; value: string }
    | { type: 'transform'; name: string; x: number; y: number; width: number; height: number }
    | { type: 'artboard'; name: string },
): string {
  switch (event.type) {
    case 'selection':
      return `${event.name}, ${event.kind}, selected`;
    case 'tool':
      return `${event.label} tool`;
    case 'colour':
      return `${event.label} ${event.value}`;
    case 'transform':
      return `${event.name} at ${Math.round(event.x)}, ${Math.round(event.y)}, ${Math.round(event.width)} by ${Math.round(event.height)} points`;
    case 'artboard':
      return `Artboard ${event.name}`;
  }
}

/** Image automation pure logic (slice 11, parity §21): action sets with
 * conditional/stop/menu/path steps, playback planning, batch naming,
 * image-processor + droplet presets, script-event bindings, declarative
 * plugin manifests, and contact-sheet / picture-package layout. No I/O;
 * the server executor lives in src/server/image-automation.ts. */

export type AutomationStep =
  | {
      kind: 'adjust';
      brightness?: number | undefined;
      contrast?: number | undefined;
      saturation?: number | undefined;
      hue?: number | undefined;
      invert?: boolean | undefined;
      grayscale?: boolean | undefined;
    }
  | { kind: 'filter'; filter: string; params?: Record<string, unknown> }
  | { kind: 'resize'; width: number; height: number }
  | { kind: 'convertMode'; mode: string; colors?: number | undefined }
  | { kind: 'convertProfile'; profile: string; intent?: string | undefined }
  | { kind: 'flatten' }
  | { kind: 'stop'; message: string; allowContinue?: boolean | undefined }
  | { kind: 'menuItem'; command: string }
  | { kind: 'insertPath'; pathName: string }
  | {
      kind: 'conditional';
      condition: ActionCondition;
      thenActionId?: string | undefined;
      elseActionId?: string | undefined;
    }
  | { kind: 'layerVisibility'; layerName: string; visible: boolean }
  | { kind: 'layerOpacity'; layerName: string; opacity: number }
  | { kind: 'duplicateLayer'; layerName?: string | undefined }
  | { kind: 'renameLayer'; layerName: string; newName: string };

export interface ActionStepRecord {
  id: string;
  label: string;
  enabled: boolean;
  /** Modal control: playback pauses for parameters before this step. */
  modal?: boolean | undefined;
  step: AutomationStep;
}

export type ActionCondition =
  | { type: 'documentLandscape' }
  | { type: 'documentPortrait' }
  | { type: 'documentSquare' }
  | { type: 'hasSelection' }
  | { type: 'noSelection' }
  | { type: 'layerCountAtLeast'; count: number }
  | { type: 'hasLayerKind'; layerKind: string }
  | { type: 'colorModeIs'; mode: string }
  | { type: 'widthAtLeast'; width: number }
  | { type: 'heightAtLeast'; height: number };

export interface ImageAction {
  id: string;
  name: string;
  functionKey?: string | undefined;
  color?: string | undefined;
  steps: ActionStepRecord[];
}

export interface ActionSet {
  id: string;
  name: string;
  actions: ImageAction[];
}

export interface DocSummary {
  width: number;
  height: number;
  layerCount: number;
  layerKinds: string[];
  hasSelection: boolean;
  colorMode: string;
}

export function evaluateCondition(condition: ActionCondition, doc: DocSummary): boolean {
  switch (condition.type) {
    case 'documentLandscape':
      return doc.width > doc.height;
    case 'documentPortrait':
      return doc.height > doc.width;
    case 'documentSquare':
      return doc.width === doc.height;
    case 'hasSelection':
      return doc.hasSelection;
    case 'noSelection':
      return !doc.hasSelection;
    case 'layerCountAtLeast':
      return doc.layerCount >= condition.count;
    case 'hasLayerKind':
      return doc.layerKinds.includes(condition.layerKind);
    case 'colorModeIs':
      return doc.colorMode === condition.mode;
    case 'widthAtLeast':
      return doc.width >= condition.width;
    case 'heightAtLeast':
      return doc.height >= condition.height;
  }
}

const clampStr = (v: unknown, max: number, fallback = '') =>
  typeof v === 'string' ? v.slice(0, max) : fallback;

/** Normalise untrusted action-set data (import / router input): caps
 * counts, drops malformed steps, keeps ids stable when present. */
export function normalizeActionSets(input: unknown): ActionSet[] {
  if (!Array.isArray(input)) return [];
  const sets: ActionSet[] = [];
  for (const rawSet of input.slice(0, 50)) {
    if (!rawSet || typeof rawSet !== 'object') continue;
    const set = rawSet as Record<string, unknown>;
    const actions: ImageAction[] = [];
    for (const rawAction of (Array.isArray(set.actions) ? set.actions : []).slice(0, 200)) {
      if (!rawAction || typeof rawAction !== 'object') continue;
      const action = rawAction as Record<string, unknown>;
      const steps: ActionStepRecord[] = [];
      for (const rawStep of (Array.isArray(action.steps) ? action.steps : []).slice(0, 500)) {
        if (!rawStep || typeof rawStep !== 'object') continue;
        const rec = rawStep as Record<string, unknown>;
        const step = rec.step as AutomationStep | undefined;
        if (!step || typeof step !== 'object' || typeof step.kind !== 'string') continue;
        steps.push({
          id: clampStr(rec.id, 64) || `step-${steps.length + 1}`,
          label: clampStr(rec.label, 120, step.kind),
          enabled: rec.enabled !== false,
          modal: rec.modal === true,
          step,
        });
      }
      actions.push({
        id: clampStr(action.id, 64) || `action-${actions.length + 1}`,
        name: clampStr(action.name, 120, 'Untitled action'),
        functionKey: clampStr(action.functionKey, 24) || undefined,
        color: clampStr(action.color, 32) || undefined,
        steps,
      });
    }
    sets.push({
      id: clampStr(set.id, 64) || `set-${sets.length + 1}`,
      name: clampStr(set.name, 120, 'Untitled set'),
      actions,
    });
  }
  return sets;
}

export function findAction(
  sets: ActionSet[],
  actionId: string,
): { set: ActionSet; action: ImageAction } | null {
  for (const set of sets) {
    const action = set.actions.find((a) => a.id === actionId || a.name === actionId);
    if (action) return { set, action };
  }
  return null;
}

export type PlaybackMode = 'accelerated' | 'step-by-step' | 'pause';

export interface PlaybackPlanEntry {
  actionName: string;
  label: string;
  step: AutomationStep;
  /** Pause before this entry (modal control, stop, or playback mode). */
  pauseBeforeMs: number;
  modal: boolean;
}

/** Expand an action into a flat playback plan: disabled steps skipped,
 * conditionals resolved against the document summary (recursing into
 * then/else actions with a cycle/depth guard), stops and modal steps
 * marked as pauses. Execution itself is the server's job. */
export function playbackPlan(
  sets: ActionSet[],
  actionId: string,
  doc: DocSummary,
  options: { mode?: PlaybackMode | undefined; pauseMs?: number | undefined } = {},
): { entries: PlaybackPlanEntry[]; warnings: string[] } {
  const entries: PlaybackPlanEntry[] = [];
  const warnings: string[] = [];
  const pauseMs = Math.min(60_000, Math.max(0, options.pauseMs ?? 1000));
  const visit = (id: string, depth: number, seen: Set<string>) => {
    if (depth > 8) {
      warnings.push(`Conditional nesting too deep at ${id}`);
      return;
    }
    if (seen.has(id)) {
      warnings.push(`Action cycle skipped: ${id}`);
      return;
    }
    const found = findAction(sets, id);
    if (!found) {
      warnings.push(`Action not found: ${id}`);
      return;
    }
    const nextSeen = new Set(seen).add(found.action.id);
    for (const rec of found.action.steps) {
      if (!rec.enabled) continue;
      if (rec.step.kind === 'conditional') {
        const branch = evaluateCondition(rec.step.condition, doc)
          ? rec.step.thenActionId
          : rec.step.elseActionId;
        if (branch) visit(branch, depth + 1, nextSeen);
        continue;
      }
      entries.push({
        actionName: found.action.name,
        label: rec.label,
        step: rec.step,
        modal: rec.modal === true || rec.step.kind === 'stop',
        pauseBeforeMs:
          rec.step.kind === 'stop' || rec.modal
            ? pauseMs
            : options.mode === 'pause'
              ? pauseMs
              : options.mode === 'step-by-step'
                ? pauseMs
                : 0,
      });
    }
  };
  visit(actionId, 0, new Set());
  return { entries, warnings };
}

/** Built-in sample action library (Photoshop's Default Actions analogue). */
export function sampleActionSets(): ActionSet[] {
  const rec = (label: string, step: AutomationStep): ActionStepRecord => ({
    id: label.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    label,
    enabled: true,
    step,
  });
  return [
    {
      id: 'default-actions',
      name: 'Default Actions',
      actions: [
        {
          id: 'vignette',
          name: 'Vignette',
          functionKey: 'F2',
          color: 'orange',
          steps: [
            rec('Duplicate layer', { kind: 'duplicateLayer' }),
            rec('Gaussian blur', {
              kind: 'filter',
              filter: 'gaussian-blur',
              params: { radius: 8 },
            }),
            rec('Darken', { kind: 'adjust', brightness: -0.15, contrast: 0.1 }),
          ],
        },
        {
          id: 'sepia',
          name: 'Sepia',
          functionKey: 'F3',
          color: 'yellow',
          steps: [
            rec('Desaturate', { kind: 'adjust', saturation: -1 }),
            rec('Warm tint', { kind: 'adjust', hue: 25, saturation: 0.35 }),
          ],
        },
        {
          id: 'web-1024',
          name: 'Resize for Web 1024',
          steps: [
            rec('Conditional resize', {
              kind: 'conditional',
              condition: { type: 'documentLandscape' },
              thenActionId: 'web-landscape',
              elseActionId: 'web-portrait',
            }),
          ],
        },
        {
          id: 'web-landscape',
          name: 'Web Landscape',
          steps: [rec('Resize 1024 wide', { kind: 'resize', width: 1024, height: 768 })],
        },
        {
          id: 'web-portrait',
          name: 'Web Portrait',
          steps: [rec('Resize 768 wide', { kind: 'resize', width: 768, height: 1024 })],
        },
        {
          id: 'flatten-export',
          name: 'Flatten and sRGB',
          steps: [
            rec('Stop: check layers', {
              kind: 'stop',
              message: 'Flattening merges all layers. Continue?',
              allowContinue: true,
            }),
            rec('Convert to sRGB', { kind: 'convertProfile', profile: 'srgb' }),
            rec('Flatten', { kind: 'flatten' }),
          ],
        },
      ],
    },
  ];
}

/** Action-set file: Dockflow `.atn` container (header + JSON payload).
 * Import also accepts plain JSON (array of sets or one set). */
export const ACTION_SET_MAGIC = 'DOCKFLOW-ATN-1\n';

export function exportActionSetFile(set: ActionSet): string {
  return ACTION_SET_MAGIC + JSON.stringify(set, null, 2);
}

export function importActionSetFile(content: string): ActionSet[] {
  const body = content.startsWith(ACTION_SET_MAGIC)
    ? content.slice(ACTION_SET_MAGIC.length)
    : content;
  const parsed: unknown = JSON.parse(body);
  return normalizeActionSets(Array.isArray(parsed) ? parsed : [parsed]);
}

// --- Batch / Image Processor / droplets ---

export interface BatchNaming {
  template: string;
  startSerial?: number | undefined;
}

export function batchFileName(
  naming: BatchNaming,
  item: { name: string; index: number; width: number; height: number; format: string },
  date = new Date(),
): string {
  const base = item.name.replace(/\.[^.]+$/, '');
  const serial = (naming.startSerial ?? 1) + item.index;
  const pad = (n: number, w: number) => String(n).padStart(w, '0');
  const name = (naming.template || '{name}')
    .replaceAll('{name}', base)
    .replaceAll('{serial}', pad(serial, 3))
    .replaceAll('{serial:1}', String(serial))
    .replaceAll('{serial:2}', pad(serial, 2))
    .replaceAll('{serial:4}', pad(serial, 4))
    .replaceAll('{width}', String(item.width))
    .replaceAll('{height}', String(item.height))
    .replaceAll('{format}', item.format)
    .replaceAll(
      '{date}',
      `${date.getFullYear()}${pad(date.getMonth() + 1, 2)}${pad(date.getDate(), 2)}`,
    )
    .replace(/[\\/:*?"<>|]+/g, '-')
    .trim();
  return name || base || `image-${serial}`;
}

/** Make batch output names unique by appending -2, -3, … */
export function dedupeFileNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    if (count === 1) return name;
    const dot = name.lastIndexOf('.');
    return dot > 0 ? `${name.slice(0, dot)}-${count}${name.slice(dot)}` : `${name}-${count}`;
  });
}

export interface ProcessorFormat {
  format: 'jpeg' | 'psd' | 'tiff' | 'png' | 'webp';
  quality?: number | undefined;
  resizeToFit?: { width: number; height: number } | undefined;
  convertToSrgb?: boolean | undefined;
}

export interface ImageProcessorOptions {
  formats: ProcessorFormat[];
  naming: BatchNaming;
  copyright?: string | undefined;
  includeMetadata?: boolean | undefined;
  actionId?: string | undefined;
}

export function normalizeProcessorOptions(input: ImageProcessorOptions): ImageProcessorOptions {
  const formats = (input.formats?.length ? input.formats : [{ format: 'jpeg' as const }])
    .slice(0, 5)
    .map((f) => ({
      format: f.format,
      quality: Math.min(100, Math.max(1, Math.round(f.quality ?? 90))),
      resizeToFit: f.resizeToFit
        ? {
            width: Math.min(16384, Math.max(1, Math.round(f.resizeToFit.width))),
            height: Math.min(16384, Math.max(1, Math.round(f.resizeToFit.height))),
          }
        : undefined,
      convertToSrgb: f.convertToSrgb !== false,
    }));
  return {
    formats,
    naming: {
      template: input.naming?.template || '{name}',
      startSerial: input.naming?.startSerial,
    },
    copyright: input.copyright?.slice(0, 500),
    includeMetadata: input.includeMetadata !== false,
    actionId: input.actionId,
  };
}

/** Fit (w,h) inside a box preserving aspect; never upscale. */
export function fitWithin(
  width: number,
  height: number,
  box: { width: number; height: number },
): { width: number; height: number } {
  const scale = Math.min(1, box.width / width, box.height / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export interface DropletPreset {
  id: string;
  name: string;
  actionId?: string | undefined;
  processor: ImageProcessorOptions;
  suppressDialogs?: boolean | undefined;
  includeSubfolders?: boolean | undefined;
}

export interface ScriptEventBinding {
  id: string;
  event: string;
  actionId?: string | undefined;
  script?: string | undefined;
  enabled: boolean;
}

export const SCRIPT_EVENTS = [
  'openDocument',
  'saveDocument',
  'closeDocument',
  'newDocument',
  'exportDocument',
  'printDocument',
  'layerCreated',
  'layerDeleted',
  'selectionChanged',
  'historyChanged',
] as const;

export function bindingsForEvent(
  bindings: ScriptEventBinding[],
  event: string,
): ScriptEventBinding[] {
  return bindings.filter((b) => b.enabled && b.event === event);
}

// --- Declarative plugins (sandboxed contract, no arbitrary code) ---

export type PluginKind = 'filter' | 'file-format' | 'automation' | 'panel';

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  kind: PluginKind;
  description?: string | undefined;
  /** filter/automation plugins: steps applied on run. */
  steps?: AutomationStep[] | undefined;
  /** file-format plugins: export format they provide. */
  format?: ProcessorFormat['format'] | undefined;
  /** panel plugins: declarative fields rendered by the host. */
  panel?:
    | {
        title: string;
        fields: { id: string; label: string; type: 'text' | 'number' | 'toggle' }[];
      }
    | undefined;
  marketplaceStatus?: 'local' | 'listed' | 'verified' | undefined;
  /** Scripting API version the plugin targets (slice 22, §37). */
  apiVersion?: string | undefined;
  /** Declared permissions from the §37 allowlist. */
  permissions?: string[] | undefined;
  /** Disabled plugins stay installed but refuse to run. */
  enabled?: boolean | undefined;
}

export function validatePluginManifest(input: unknown): {
  plugin?: PluginManifest | undefined;
  errors: string[];
} {
  const errors: string[] = [];
  if (!input || typeof input !== 'object') return { errors: ['manifest must be an object'] };
  const m = input as Record<string, unknown>;
  const id = clampStr(m.id, 80);
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(id)) errors.push('id must be a slug');
  const name = clampStr(m.name, 120);
  if (!name) errors.push('name is required');
  const version = clampStr(m.version, 32);
  if (!/^\d+\.\d+\.\d+/.test(version)) errors.push('version must be semver-like');
  const kind = m.kind as PluginKind;
  if (!['filter', 'file-format', 'automation', 'panel'].includes(kind)) errors.push('unknown kind');
  if ((kind === 'filter' || kind === 'automation') && !Array.isArray(m.steps))
    errors.push(`${kind} plugin needs steps`);
  if (kind === 'file-format' && !m.format) errors.push('file-format plugin needs format');
  if (kind === 'panel' && !(m.panel && typeof m.panel === 'object'))
    errors.push('panel plugin needs panel descriptor');
  const apiVersion = clampStr(m.apiVersion, 32) || '1.0.0';
  if (!/^1\.\d+\.\d+$/.test(apiVersion))
    errors.push(`apiVersion ${apiVersion} is not supported (scripting API 1.x)`);
  const Permissions = [
    'document.read',
    'document.write',
    'selection.write',
    'export',
    'panel',
    'automation',
  ];
  const required: Record<string, string[]> = {
    filter: ['document.read', 'document.write'],
    automation: ['document.read', 'document.write'],
    'file-format': ['document.read', 'export'],
    panel: ['panel'],
  };
  const permissions = Array.isArray(m.permissions)
    ? [...new Set(m.permissions.filter((p): p is string => typeof p === 'string'))]
    : (required[kind] ?? []);
  for (const permission of permissions)
    if (!Permissions.includes(permission)) errors.push(`unknown permission: ${permission}`);
  for (const permission of required[kind] ?? [])
    if (!permissions.includes(permission))
      errors.push(`${kind} plugin must declare permission ${permission}`);
  if (errors.length) return { errors };
  return {
    errors,
    plugin: {
      id,
      name,
      version,
      kind,
      description: clampStr(m.description, 500) || undefined,
      steps: Array.isArray(m.steps) ? (m.steps as AutomationStep[]).slice(0, 100) : undefined,
      format: m.format as PluginManifest['format'],
      panel: m.panel as PluginManifest['panel'],
      marketplaceStatus: 'local',
      apiVersion,
      permissions,
      enabled: m.enabled !== false,
    },
  };
}

// --- Contact sheet / picture package layout ---

export interface SheetLayout {
  pageWidth: number;
  pageHeight: number;
  columns: number;
  rows: number;
  margin: number;
  gutter: number;
  labelHeight: number;
  cells: { x: number; y: number; width: number; height: number }[];
}

export function contactSheetLayout(
  count: number,
  options: {
    pageWidth?: number | undefined;
    pageHeight?: number | undefined;
    columns?: number | undefined;
    margin?: number | undefined;
    gutter?: number | undefined;
    labels?: boolean | undefined;
  } = {},
): SheetLayout {
  const pageWidth = Math.min(8192, Math.max(100, options.pageWidth ?? 1240));
  const pageHeight = Math.min(8192, Math.max(100, options.pageHeight ?? 1754));
  const margin = Math.min(400, Math.max(0, options.margin ?? 48));
  const gutter = Math.min(200, Math.max(0, options.gutter ?? 24));
  const columns = Math.min(12, Math.max(1, Math.round(options.columns ?? 4)));
  const rows = Math.max(1, Math.ceil(Math.max(1, count) / columns));
  const labelHeight = options.labels === false ? 0 : 28;
  const cellWidth = (pageWidth - margin * 2 - gutter * (columns - 1)) / columns;
  const cellHeight = (pageHeight - margin * 2 - gutter * (rows - 1)) / rows;
  const cells = Array.from({ length: count }, (_, i) => ({
    x: Math.round(margin + (i % columns) * (cellWidth + gutter)),
    y: Math.round(margin + Math.floor(i / columns) * (cellHeight + gutter)),
    width: Math.round(cellWidth),
    height: Math.round(cellHeight - labelHeight),
  }));
  return { pageWidth, pageHeight, columns, rows, margin, gutter, labelHeight, cells };
}

/** Picture package: one image repeated at several print sizes on a page. */
export function picturePackageLayout(
  sizes: { width: number; height: number; count: number }[],
  page = { width: 1240, height: 1754 },
  margin = 48,
  gutter = 24,
): { x: number; y: number; width: number; height: number }[] {
  const cells: { x: number; y: number; width: number; height: number }[] = [];
  let x = margin;
  let y = margin;
  let rowHeight = 0;
  for (const size of sizes.slice(0, 8)) {
    for (let i = 0; i < Math.min(24, size.count); i++) {
      if (x + size.width > page.width - margin && x > margin) {
        x = margin;
        y += rowHeight + gutter;
        rowHeight = 0;
      }
      if (y + size.height > page.height - margin) return cells;
      cells.push({ x, y, width: size.width, height: size.height });
      x += size.width + gutter;
      rowHeight = Math.max(rowHeight, size.height);
    }
  }
  return cells;
}

export interface AutomationState {
  actionSets: ActionSet[];
  droplets: DropletPreset[];
  scriptEvents: ScriptEventBinding[];
  plugins: PluginManifest[];
  buttonMode?: boolean | undefined;
  playbackMode?: PlaybackMode | undefined;
}

export const DEFAULT_AUTOMATION: AutomationState = {
  actionSets: [],
  droplets: [],
  scriptEvents: [],
  plugins: [],
  buttonMode: false,
  playbackMode: 'accelerated',
};

export function normalizeAutomationState(
  input: Partial<AutomationState> | undefined,
): AutomationState {
  return {
    actionSets: normalizeActionSets(input?.actionSets ?? []),
    droplets: (input?.droplets ?? []).slice(0, 50),
    scriptEvents: (input?.scriptEvents ?? []).slice(0, 100),
    plugins: (input?.plugins ?? [])
      .map((p) => validatePluginManifest(p).plugin)
      .filter((p): p is PluginManifest => !!p)
      .slice(0, 100),
    buttonMode: input?.buttonMode === true,
    playbackMode: input?.playbackMode ?? 'accelerated',
  };
}

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * CAD customisation engine (Fusion parity §17): the command catalogue
 * with Fusion-default bindings (L line, C circle, E extrude, Q
 * press-pull, S shortcut bar…) that the shell keybinding registry
 * makes rebindable with conflict detection; toolbar pins per
 * workspace, shortcut-bar and marking-menu sets; mouse/navigation
 * presets; preferences; add-in manifests; a sandboxed Python-style
 * script console against the design model (interpreted command DSL,
 * never eval); macro recording/replay; batch operations; viewport
 * colours following the Dockflow theme stack with CAD overrides.
 */
import type {
  CadAddIn,
  CadCustomisation,
  CadDesign,
  CadMousePreset,
  CadPreferences,
  CadWorkspaceId,
} from './cad-types';

export interface CadCommand {
  id: string;
  label: string;
  workspace: CadWorkspaceId;
  /** Fusion-default binding (shell format; '' = unbound by default). */
  defaultBinding: string;
}

export const CAD_COMMANDS: CadCommand[] = [
  { id: 'cad.sketch.line', label: 'Line', workspace: 'sketch', defaultBinding: 'l' },
  { id: 'cad.sketch.circle', label: 'Circle', workspace: 'sketch', defaultBinding: 'c' },
  { id: 'cad.sketch.rectangle', label: 'Rectangle', workspace: 'sketch', defaultBinding: 'r' },
  { id: 'cad.sketch.arc', label: 'Arc', workspace: 'sketch', defaultBinding: 'a' },
  {
    id: 'cad.sketch.dimension',
    label: 'Sketch dimension',
    workspace: 'sketch',
    defaultBinding: 'd',
  },
  { id: 'cad.sketch.close', label: 'Close profile', workspace: 'sketch', defaultBinding: '' },
  { id: 'cad.solid.extrude', label: 'Extrude', workspace: 'solid', defaultBinding: 'e' },
  { id: 'cad.solid.pressPull', label: 'Press/pull', workspace: 'solid', defaultBinding: 'q' },
  { id: 'cad.solid.revolve', label: 'Revolve', workspace: 'solid', defaultBinding: '' },
  { id: 'cad.solid.fillet', label: 'Fillet', workspace: 'solid', defaultBinding: 'f' },
  { id: 'cad.solid.chamfer', label: 'Chamfer', workspace: 'solid', defaultBinding: '' },
  { id: 'cad.solid.hole', label: 'Hole', workspace: 'solid', defaultBinding: 'h' },
  { id: 'cad.solid.box', label: 'Box', workspace: 'solid', defaultBinding: '' },
  { id: 'cad.solid.cylinder', label: 'Cylinder', workspace: 'solid', defaultBinding: '' },
  { id: 'cad.solid.mirror', label: 'Mirror', workspace: 'solid', defaultBinding: '' },
  { id: 'cad.solid.pattern', label: 'Pattern', workspace: 'solid', defaultBinding: '' },
  { id: 'cad.inspect.measure', label: 'Measure', workspace: 'inspect', defaultBinding: 'i' },
  { id: 'cad.assemble.joint', label: 'Joint', workspace: 'assemble', defaultBinding: 'j' },
  { id: 'cad.design.new', label: 'New design', workspace: 'design', defaultBinding: '' },
  { id: 'cad.design.save', label: 'Save design', workspace: 'design', defaultBinding: 'mod+s' },
  { id: 'cad.shortcutBar', label: 'Shortcut bar', workspace: 'design', defaultBinding: 's' },
  {
    id: 'cad.electronics.fit',
    label: 'Enclosure fit check',
    workspace: 'electronics',
    defaultBinding: '',
  },
];

export const CAD_WORKSPACES: Array<{ id: CadWorkspaceId; label: string }> = [
  { id: 'design', label: 'Design' },
  { id: 'sketch', label: 'Sketch' },
  { id: 'solid', label: 'Solid' },
  { id: 'surface', label: 'Surface' },
  { id: 'form', label: 'Form' },
  { id: 'sheet-metal', label: 'Sheet Metal' },
  { id: 'assemble', label: 'Assemble' },
  { id: 'inspect', label: 'Inspect' },
  { id: 'electronics', label: 'Electronics' },
];

export const MOUSE_PRESETS: Record<
  CadMousePreset,
  { label: string; orbit: string; pan: string; zoom: string; select: string }
> = {
  fusion: {
    label: 'Fusion',
    orbit: 'Shift+middle-drag',
    pan: 'Middle-drag',
    zoom: 'Wheel',
    select: 'Left click',
  },
  solidworks: {
    label: 'SolidWorks',
    orbit: 'Middle-drag',
    pan: 'Ctrl+middle-drag',
    zoom: 'Wheel',
    select: 'Left click',
  },
  inventor: {
    label: 'Inventor',
    orbit: 'F4+left-drag',
    pan: 'Middle-drag',
    zoom: 'Wheel',
    select: 'Left click',
  },
  tinkercad: {
    label: 'Tinkercad',
    orbit: 'Right-drag',
    pan: 'Shift+right-drag',
    zoom: 'Wheel',
    select: 'Left click',
  },
};

export const DEFAULT_CAD_PREFERENCES: CadPreferences = {
  units: 'mm',
  precision: 2,
  graphicsQuality: 'high',
  autosaveIntervalSec: 300,
  defaultMaterialId: 'aluminium-6061',
  defaultAppearanceId: '',
  threadStandard: 'iso-metric',
  sketchInference: true,
  sketchSnapping: true,
  snapIncrementMm: 1,
  angleSnapDeg: 5,
  viewportBackground: '',
  viewportEdgeColour: '',
};

export function defaultCustomisation(): CadCustomisation {
  return {
    toolbarPins: {
      sketch: [
        'cad.sketch.line',
        'cad.sketch.circle',
        'cad.sketch.rectangle',
        'cad.sketch.dimension',
      ],
      solid: ['cad.solid.extrude', 'cad.solid.pressPull', 'cad.solid.fillet', 'cad.solid.hole'],
      design: ['cad.design.new', 'cad.design.save'],
    },
    shortcutBar: [
      'cad.solid.extrude',
      'cad.sketch.circle',
      'cad.solid.fillet',
      'cad.inspect.measure',
    ],
    markingMenus: {
      face: ['cad.solid.extrude', 'cad.solid.pressPull', 'cad.solid.fillet', 'cad.inspect.measure'],
      edge: ['cad.solid.fillet', 'cad.solid.chamfer', 'cad.inspect.measure'],
      body: ['cad.solid.mirror', 'cad.solid.pattern', 'cad.inspect.measure'],
      sketch: ['cad.sketch.line', 'cad.sketch.circle', 'cad.sketch.dimension', 'cad.sketch.close'],
    },
    mousePreset: 'fusion',
    preferences: { ...DEFAULT_CAD_PREFERENCES },
    addIns: [],
    macro: [],
    macroRecording: false,
  };
}

const knownCommand = (id: string, addIns: CadAddIn[] = []) =>
  CAD_COMMANDS.some((c) => c.id === id) ||
  addIns.some((a) => a.enabled && a.commands.some((c) => c.id === id));

const cleanIds = (ids: string[] | undefined, addIns: CadAddIn[]) =>
  [...new Set((ids ?? []).filter((id) => knownCommand(id, addIns)))].slice(0, 64);

export function normalizeCustomisation(
  input: Partial<CadCustomisation> | undefined,
): CadCustomisation {
  const base = defaultCustomisation();
  if (!input) return base;
  const addIns = (input.addIns ?? []).slice(0, 50).map(normalizeAddIn);
  const prefs = { ...base.preferences, ...(input.preferences ?? {}) };
  prefs.precision = Math.min(6, Math.max(0, Math.round(prefs.precision) || 0));
  prefs.autosaveIntervalSec = Math.min(86400, Math.max(0, prefs.autosaveIntervalSec || 0));
  prefs.snapIncrementMm = Math.min(1000, Math.max(0.001, prefs.snapIncrementMm || 1));
  prefs.angleSnapDeg = Math.min(90, Math.max(0.1, prefs.angleSnapDeg || 5));
  const toolbarPins: CadCustomisation['toolbarPins'] = {};
  for (const workspace of CAD_WORKSPACES) {
    const pins = cleanIds(input.toolbarPins?.[workspace.id], addIns);
    if (pins.length) toolbarPins[workspace.id] = pins;
  }
  const markingMenus: Record<string, string[]> = {};
  for (const [context, ids] of Object.entries(input.markingMenus ?? {}).slice(0, 32)) {
    const cleaned = cleanIds(ids, addIns);
    if (cleaned.length) markingMenus[context.slice(0, 40)] = cleaned;
  }
  return {
    toolbarPins: Object.keys(toolbarPins).length ? toolbarPins : base.toolbarPins,
    shortcutBar: cleanIds(input.shortcutBar, addIns).length
      ? cleanIds(input.shortcutBar, addIns)
      : base.shortcutBar,
    markingMenus: Object.keys(markingMenus).length ? markingMenus : base.markingMenus,
    mousePreset:
      input.mousePreset && input.mousePreset in MOUSE_PRESETS ? input.mousePreset : 'fusion',
    preferences: prefs,
    addIns,
    macro: (input.macro ?? []).slice(0, 1000),
    macroRecording: Boolean(input.macroRecording),
  };
}

export function normalizeAddIn(addIn: CadAddIn): CadAddIn {
  return {
    id: addIn.id.replace(/[^a-z0-9.-]/gi, '-').slice(0, 80) || 'add-in',
    name: addIn.name.slice(0, 120) || 'Add-in',
    version: addIn.version.slice(0, 40) || '0.1.0',
    description: addIn.description.slice(0, 500),
    enabled: addIn.enabled !== false,
    commands: (addIn.commands ?? []).slice(0, 64).map((command) => ({
      id: command.id.replace(/[^a-z0-9.-]/gi, '-').slice(0, 100),
      label: command.label.slice(0, 120),
      workspace: CAD_WORKSPACES.some((w) => w.id === command.workspace)
        ? command.workspace
        : 'design',
    })),
  };
}

/** Validate an add-in manifest (JSON text) before registration. */
export function parseAddInManifest(text: string): { addIn: CadAddIn | null; errors: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    ignoreCaughtError(
      'parse add-in manifest',
      error,
      'a non-JSON manifest is reported to the caller as an error entry',
    );
    return { addIn: null, errors: ['manifest is not valid JSON'] };
  }
  const manifest = parsed as Partial<CadAddIn>;
  const errors: string[] = [];
  if (!manifest.id) errors.push('manifest.id is required');
  if (!manifest.name) errors.push('manifest.name is required');
  if (!Array.isArray(manifest.commands) || manifest.commands.length === 0)
    errors.push('manifest.commands must list at least one command');
  for (const command of manifest.commands ?? []) {
    if (!command.id || !command.label) errors.push('every command needs id and label');
    if (CAD_COMMANDS.some((c) => c.id === command.id))
      errors.push(`command ${command.id} collides with a built-in command`);
  }
  if (errors.length) return { addIn: null, errors };
  return {
    addIn: normalizeAddIn({
      id: manifest.id ?? '',
      name: manifest.name ?? '',
      version: manifest.version ?? '0.1.0',
      description: manifest.description ?? '',
      commands: manifest.commands ?? [],
      enabled: true,
    }),
    errors: [],
  };
}

/** Binding conflicts inside the catalogue + user overrides. */
export function cadBindingConflicts(overrides: Record<string, string>) {
  const byBinding = new Map<string, string[]>();
  for (const command of CAD_COMMANDS) {
    const binding = overrides[command.id] ?? command.defaultBinding;
    if (!binding) continue;
    byBinding.set(binding, [...(byBinding.get(binding) ?? []), command.id]);
  }
  return [...byBinding.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([binding, commandIds]) => ({ binding, commandIds }));
}

/** Viewport colours: CAD overrides win, else the theme stack values. */
export function resolveViewportColours(
  preferences: CadPreferences,
  theme: { background: string; edge: string },
) {
  return {
    background: preferences.viewportBackground || theme.background,
    edge: preferences.viewportEdgeColour || theme.edge,
    followsTheme: !preferences.viewportBackground && !preferences.viewportEdgeColour,
  };
}

// --- Script console (sandboxed Python-style DSL, interpreted) ---

export interface CadScriptResult {
  design: CadDesign;
  output: string[];
  errors: string[];
  /** Operations performed, for macro recording. */
  operations: string[];
}

export const SCRIPT_HELP = [
  'design.add_box(name, x, y, z)          # primitive box, size mm',
  'design.add_cylinder(name, radius, height)',
  'design.set_parameter(name, value)      # user parameter',
  'design.suppress(feature_name) / design.unsuppress(feature_name)',
  'design.rename_feature(old, new)',
  'print(design.features) / print(design.parameters)',
].join('\n');

/**
 * Run a script against the design model. The grammar is deliberately
 * a closed command set (no eval, no host access): each line is one
 * `design.<op>(args)` or `print(...)` call with literal arguments.
 */
export function runCadScript(design: CadDesign, script: string): CadScriptResult {
  const next: CadDesign = structuredClone(design);
  const output: string[] = [];
  const errors: string[] = [];
  const operations: string[] = [];
  let counter = next.features.length + 1;
  const lines = script
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  if (lines.length > 500) errors.push('script exceeds 500 lines');
  for (const line of lines.slice(0, 500)) {
    const match = line.match(/^(?:design\.(\w+)|print)\((.*)\)$/);
    if (!match) {
      errors.push(`cannot parse: ${line}`);
      continue;
    }
    const [, op, argText = ''] = match;
    const args = argText
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean)
      .map((a) => {
        const quoted = a.match(/^['"](.*)['"]$/);
        return quoted ? quoted[1] : Number(a);
      });
    if (!op) {
      if (argText.includes('features'))
        output.push(next.features.map((f) => `${f.kind}:${f.name}`).join(', ') || '(no features)');
      else if (argText.includes('parameters'))
        output.push(
          (next.parameters ?? []).map((p) => `${p.name}=${p.value}`).join(', ') ||
            '(no parameters)',
        );
      else output.push(String(args[0] ?? ''));
      continue;
    }
    const name = String(args[0] ?? '');
    switch (op) {
      case 'add_box': {
        const [x, y, z] = [Number(args[1]) || 10, Number(args[2]) || 10, Number(args[3]) || 10];
        next.features.push({
          id: `script-box-${counter++}`,
          kind: 'primitive',
          name: name || 'Box',
          shape: 'box',
          size: [x, y, z],
          origin: [0, 0, z / 2],
          operation: 'join',
        } as CadDesign['features'][number]);
        operations.push(line);
        output.push(`added box ${name} ${x}×${y}×${z}`);
        break;
      }
      case 'add_cylinder': {
        const radius = Number(args[1]) || 5;
        const height = Number(args[2]) || 10;
        next.features.push({
          id: `script-cylinder-${counter++}`,
          kind: 'primitive',
          name: name || 'Cylinder',
          shape: 'cylinder',
          size: [radius, height, 0],
          origin: [0, 0, height / 2],
          operation: 'join',
        } as CadDesign['features'][number]);
        operations.push(line);
        output.push(`added cylinder ${name} r${radius} h${height}`);
        break;
      }
      case 'set_parameter': {
        const value = Number(args[1]);
        if (!name || !Number.isFinite(value)) {
          errors.push(`set_parameter needs name and numeric value: ${line}`);
          break;
        }
        next.parameters = [
          ...(next.parameters ?? []).filter((p) => p.name !== name),
          { name, value, unit: 'mm' },
        ] as CadDesign['parameters'];
        operations.push(line);
        output.push(`${name} = ${value}`);
        break;
      }
      case 'suppress':
      case 'unsuppress': {
        const feature = next.features.find((f) => f.name === name);
        if (!feature) {
          errors.push(`unknown feature ${name}`);
          break;
        }
        (feature as { suppressed?: boolean }).suppressed = op === 'suppress';
        operations.push(line);
        output.push(`${op} ${name}`);
        break;
      }
      case 'rename_feature': {
        const feature = next.features.find((f) => f.name === name);
        if (!feature || !args[1]) {
          errors.push(`rename_feature needs an existing feature and a new name: ${line}`);
          break;
        }
        feature.name = String(args[1]);
        operations.push(line);
        output.push(`renamed ${name} → ${String(args[1])}`);
        break;
      }
      case 'help':
        output.push(SCRIPT_HELP);
        break;
      default:
        errors.push(`unknown operation design.${op} (try design.help())`);
    }
  }
  return { design: next, output, errors, operations };
}

export { SCRIPT_HELP as CAD_SCRIPT_HELP };

/** Recorded macro → replayable script text. */
export function macroToScript(customisation: CadCustomisation): string {
  return customisation.macro.map((step) => step.script).join('\n');
}

/** Batch operations plan: export every configuration, regen CAM. */
export function batchPlan(design: CadDesign, designName: string) {
  const configurations = design.configurations ?? [];
  return {
    configurationExports: (configurations.length
      ? configurations
      : [{ id: 'default', name: 'Default' }]
    ).map((config) => ({
      configurationId: config.id,
      filename: `${designName}-${config.name}.step`.replace(/\s+/g, '-'),
      format: 'STEP' as const,
    })),
    camRegenerations: (design.camSetups ?? []).map((setup) => ({
      setupId: setup.id,
      name: setup.name,
      operations: setup.operations.length,
    })),
    drawingExports: (design.drawings ?? []).map((drawing) => ({
      drawingId: drawing.id,
      name: drawing.name,
      formats: ['PDF', 'DXF', 'SVG'] as const,
    })),
  };
}

/**
 * Sketch draft-point snapping from preferences (settings-dead-b):
 * `sketchSnapping` off = raw point; on = grid snap to
 * `snapIncrementMm` (stock 1 mm = the old Math.round), plus angle
 * snap relative to the previous point when the segment direction is
 * within 2° of an `angleSnapDeg` multiple (stock behaviour preserved:
 * freehand points far from a snap angle are untouched).
 */
export function snapSketchPoint(
  prefs: CadPreferences,
  point: [number, number],
  previous?: [number, number] | undefined,
): [number, number] {
  if (!prefs.sketchSnapping) return point;
  let [x, y] = point;
  const step = prefs.angleSnapDeg;
  if (previous && step > 0) {
    const dx = x - previous[0];
    const dy = y - previous[1];
    const length = Math.hypot(dx, dy);
    if (length > 0) {
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      const snapped = Math.round(angle / step) * step;
      if (Math.abs(snapped - angle) <= Math.min(2, step / 2)) {
        const radians = (snapped * Math.PI) / 180;
        x = previous[0] + length * Math.cos(radians);
        y = previous[1] + length * Math.sin(radians);
      }
    }
  }
  const increment = prefs.snapIncrementMm > 0 ? prefs.snapIncrementMm : 1;
  const snap = (value: number) => Math.round(value / increment) * increment;
  return [snap(x), snap(y)];
}

/**
 * Crash-recovery snapshot interval from preferences: stock 300 s
 * matches the document-meta default (5 min); 0 disables the
 * preference interval and the caller falls back to document meta.
 */
export function cadRecoveryIntervalMs(prefs: CadPreferences): number | null {
  return prefs.autosaveIntervalSec > 0 ? prefs.autosaveIntervalSec * 1000 : null;
}

/* settings-dead-b2: remaining CAD preferences wired. */

/** Length in the preference unit at preference precision (stock mm/2). */
export function formatCadLength(prefs: CadPreferences, mm: number): string {
  const factors: Record<string, number> = { mm: 1, cm: 0.1, m: 0.001, in: 1 / 25.4, ft: 1 / 304.8 };
  const unit = prefs.units in factors ? prefs.units : 'mm';
  const precision = Math.min(6, Math.max(0, Math.round(prefs.precision || 0)));
  return `${(mm * (factors[unit] ?? 0)).toFixed(precision)} ${unit}`;
}

/** Viewport pixel-ratio cap from graphics quality (stock high = 2). */
export function cadPixelRatio(prefs: CadPreferences, devicePixelRatio: number): number {
  const cap = prefs.graphicsQuality === 'low' ? 1 : prefs.graphicsQuality === 'medium' ? 1.5 : 2;
  return Math.min(devicePixelRatio || 1, cap);
}

/** Viewport background override; blank/invalid keeps the design/theme value. */
export function cadViewportBackground(prefs: CadPreferences, fallback: string): string {
  return /^#[0-9a-f]{6}$/i.test(prefs.viewportBackground) ? prefs.viewportBackground : fallback;
}

/** Edge colour override; blank/invalid keeps stock #27272a. */
export function cadViewportEdgeColour(prefs: CadPreferences): string {
  return /^#[0-9a-f]{6}$/i.test(prefs.viewportEdgeColour) ? prefs.viewportEdgeColour : '#27272a';
}

/** Material/appearance a new design starts with (stock aluminium-6061 / none). */
export function cadNewDesignDefaults(prefs: CadPreferences): {
  bodyMaterialId: string;
  bodyAppearanceId?: string;
} {
  return {
    bodyMaterialId: prefs.defaultMaterialId.trim() || 'aluminium-6061',
    ...(prefs.defaultAppearanceId.trim()
      ? { bodyAppearanceId: prefs.defaultAppearanceId.trim() }
      : {}),
  };
}

/** Thread-standard preference mapped to the hole/thread spec standard. */
export function cadThreadStandard(prefs: CadPreferences): 'iso-metric' | 'unc' | 'bsp' {
  if (prefs.threadStandard === 'ansi-unified') return 'unc';
  if (prefs.threadStandard === 'bspt') return 'bsp';
  return 'iso-metric';
}

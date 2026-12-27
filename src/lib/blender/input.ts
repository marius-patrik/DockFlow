import type {
  BlenderInput,
  BlenderKeyBinding,
  BlenderKeymapPreset,
  BlenderModalKeymap,
  BlenderSceneDocument,
} from './scene-types';

/** Keyboard, mouse & input engine (slice 38, §20): pure, shared.
 * Keymap presets + binding catalogue, chord algebra, resolution
 * with panel-focus scoping, conflict detection against the Dockflow
 * shell catalogue, modal keymaps, input preferences, numeric field
 * expressions, drag-scrub maths and colour-field conversions.
 * Mutations run server-side via blender.inputOperator. */

export const INPUT_CATALOGUE = {
  operators: [
    'setPreset',
    'rebindBinding',
    'addBinding',
    'removeBinding',
    'toggleBinding',
    'restoreDefaults',
    'exportKeymap',
    'importKeymap',
    'setModalChord',
    'updatePreference',
    'addPaletteColor',
    'removePaletteColor',
    'eyedropperSample',
    'resetInput',
  ] as const,
  presets: ['blender', 'industryCompatible'] as const,
  contexts: [
    'global',
    'viewport',
    'object',
    'mesh',
    'sculpt',
    'paint',
    'curve',
    'uv',
    'shader',
    'animation',
    'sequencer',
    'tracking',
    'scripting',
    'greasePencil',
    'node',
  ] as const,
  spacebarActions: ['play', 'tools', 'search'] as const,
  shortcutOs: ['auto', 'mac', 'windows'] as const,
  /** Dockflow shell bindings the scene keymap must not shadow. */
  shellBindings: [
    { chord: 'Cmd+K', owner: 'Dockflow omnibar' },
    { chord: 'Cmd+S', owner: 'Dockflow save' },
    { chord: 'Cmd+W', owner: 'Dockflow close tab' },
    { chord: 'Cmd+T', owner: 'Dockflow new tab' },
    { chord: 'Cmd+P', owner: 'Dockflow quick open' },
    { chord: 'Cmd+,', owner: 'Dockflow settings' },
    { chord: 'Ctrl+`', owner: 'Dockflow terminal' },
  ] as const,
};

type Seed = [operator: string, label: string, context: string, chord: string];

/** Blender preset catalogue across §2–§19. */
const BLENDER_SEED: Seed[] = [
  ['view3d.orbit', 'Orbit view', 'viewport', 'MMB'],
  ['view3d.pan', 'Pan view', 'viewport', 'Shift+MMB'],
  ['view3d.dolly', 'Dolly / zoom view', 'viewport', 'Wheel'],
  ['view3d.viewAll', 'View all', 'viewport', 'Home'],
  ['view3d.viewSelected', 'View selected', 'viewport', 'Numpad.'],
  ['view3d.viewCamera', 'View active camera', 'viewport', 'Numpad0'],
  ['view3d.viewFront', 'Front view', 'viewport', 'Numpad1'],
  ['view3d.viewRight', 'Right view', 'viewport', 'Numpad3'],
  ['view3d.viewTop', 'Top view', 'viewport', 'Numpad7'],
  ['view3d.togglePerspective', 'Perspective / orthographic', 'viewport', 'Numpad5'],
  ['view3d.localView', 'Local view', 'viewport', '/'],
  ['view3d.flyWalk', 'Fly / walk navigation', 'viewport', 'Shift+`'],
  ['view3d.zoomBorder', 'Zoom border', 'viewport', 'Shift+B'],
  ['object.add', 'Add object', 'object', 'Shift+A'],
  ['object.delete', 'Delete object', 'object', 'X'],
  ['object.duplicate', 'Duplicate object', 'object', 'Shift+D'],
  ['object.duplicateLinked', 'Duplicate linked', 'object', 'Alt+D'],
  ['transform.translate', 'Move', 'global', 'G'],
  ['transform.rotate', 'Rotate', 'global', 'R'],
  ['transform.resize', 'Scale', 'global', 'S'],
  ['transform.snapMenu', 'Snap menu', 'global', 'Shift+S'],
  ['object.modeMenu', 'Mode pie menu', 'global', 'Ctrl+Tab'],
  ['view3d.shadingPie', 'Shading pie menu', 'viewport', 'Z'],
  ['view3d.pivotPie', 'Pivot pie menu', 'viewport', '.'],
  ['view3d.orientationPie', 'Orientation pie menu', 'viewport', ','],
  ['transform.proportional', 'Proportional editing', 'global', 'O'],
  ['transform.orientation', 'Transform orientation', 'global', 'Alt+Space'],
  ['object.parent', 'Parent', 'object', 'Ctrl+P'],
  ['object.clearParent', 'Clear parent', 'object', 'Alt+P'],
  ['object.join', 'Join objects', 'object', 'Ctrl+J'],
  ['object.applyTransform', 'Apply transform', 'object', 'Ctrl+A'],
  ['object.selectAll', 'Select all', 'global', 'A'],
  ['object.selectNone', 'Select none', 'global', 'Alt+A'],
  ['object.selectInvert', 'Invert selection', 'global', 'Ctrl+I'],
  ['object.hide', 'Hide selected', 'object', 'H'],
  ['object.hideUnselected', 'Hide unselected', 'object', 'Shift+H'],
  ['object.reveal', 'Reveal hidden', 'object', 'Alt+H'],
  ['mesh.extrude', 'Extrude', 'mesh', 'E'],
  ['mesh.inset', 'Inset faces', 'mesh', 'I'],
  ['mesh.bevel', 'Bevel', 'mesh', 'Ctrl+B'],
  ['mesh.loopCut', 'Loop cut', 'mesh', 'Ctrl+R'],
  ['mesh.knife', 'Knife tool', 'mesh', 'K'],
  ['mesh.fill', 'Fill / make face', 'mesh', 'F'],
  ['mesh.merge', 'Merge vertices', 'mesh', 'M'],
  ['mesh.split', 'Split', 'mesh', 'Y'],
  ['mesh.separate', 'Separate', 'mesh', 'P'],
  ['mesh.selectModeVertex', 'Vertex select mode', 'mesh', '1'],
  ['mesh.selectModeEdge', 'Edge select mode', 'mesh', '2'],
  ['mesh.selectModeFace', 'Face select mode', 'mesh', '3'],
  ['mesh.loopSelect', 'Edge loop select', 'mesh', 'Alt+LMB'],
  ['sculpt.brushSize', 'Brush size', 'sculpt', 'F'],
  ['sculpt.brushStrength', 'Brush strength', 'sculpt', 'Shift+F'],
  ['sculpt.mask', 'Mask brush', 'sculpt', 'M'],
  ['sculpt.smooth', 'Smooth brush', 'sculpt', 'Shift+LMB'],
  ['paint.sampleColor', 'Sample colour', 'paint', 'S'],
  ['paint.fill', 'Fill colour', 'paint', 'Shift+K'],
  ['curve.extrude', 'Extrude curve', 'curve', 'E'],
  ['curve.makeSegment', 'Make segment', 'curve', 'F'],
  ['uv.unwrap', 'Unwrap UV', 'uv', 'U'],
  ['uv.pin', 'Pin UV', 'uv', 'P'],
  ['shader.addNode', 'Add shader node', 'shader', 'Shift+A'],
  ['node.duplicate', 'Duplicate node', 'node', 'Shift+D'],
  ['node.mute', 'Mute node', 'node', 'M'],
  ['anim.insertKeyframe', 'Insert keyframe', 'animation', 'I'],
  ['anim.deleteKeyframe', 'Delete keyframe', 'animation', 'Alt+I'],
  ['anim.play', 'Play / pause animation', 'animation', 'Space'],
  ['anim.jumpStart', 'Jump to start frame', 'animation', 'Shift+Left'],
  ['anim.jumpEnd', 'Jump to end frame', 'animation', 'Shift+Right'],
  ['sequencer.cut', 'Cut strip', 'sequencer', 'K'],
  ['sequencer.split', 'Split strip', 'sequencer', 'Shift+K'],
  ['tracking.trackForward', 'Track forward', 'tracking', 'Ctrl+T'],
  ['tracking.clearPath', 'Clear track path', 'tracking', 'Alt+T'],
  ['scripting.run', 'Run script', 'scripting', 'Alt+P'],
  ['greasePencil.draw', 'Draw stroke', 'greasePencil', 'D'],
  ['greasePencil.erase', 'Erase stroke', 'greasePencil', 'Ctrl+D'],
  ['wm.searchMenu', 'Operator search', 'global', 'F3'],
  ['wm.quickFavourites', 'Quick favourites', 'global', 'Q'],
  ['wm.undo', 'Undo', 'global', 'Ctrl+Z'],
  ['wm.redo', 'Redo', 'global', 'Shift+Ctrl+Z'],
  ['wm.save', 'Save file', 'global', 'Ctrl+S'],
  ['wm.open', 'Open file', 'global', 'Ctrl+O'],
  ['wm.new', 'New file', 'global', 'Ctrl+N'],
  ['wm.render', 'Render image', 'global', 'F12'],
  ['wm.renderAnimation', 'Render animation', 'global', 'Ctrl+F12'],
  ['wm.screenshot', 'Screenshot', 'global', 'Ctrl+F3'],
  ['workspace.next', 'Next workspace', 'global', 'Ctrl+PageDown'],
  ['workspace.previous', 'Previous workspace', 'global', 'Ctrl+PageUp'],
];

/** Industry-compatible overrides: selection/transform on WASD-style
 * chords, Ctrl chords for file ops, Alt navigation. */
const INDUSTRY_OVERRIDES: Record<string, string> = {
  'transform.translate': 'W',
  'transform.rotate': 'E',
  'transform.resize': 'R',
  'object.delete': 'Delete',
  'object.selectAll': 'Ctrl+A',
  'object.selectNone': 'Ctrl+Shift+A',
  'view3d.orbit': 'Alt+LMB',
  'view3d.pan': 'Alt+MMB',
  'view3d.dolly': 'Alt+RMB',
  'wm.searchMenu': 'Ctrl+Shift+P',
  'mesh.extrude': 'Ctrl+E',
  'anim.play': 'Space',
  'object.modeMenu': 'Tab',
};

const MODAL_SEED: BlenderModalKeymap[] = [
  'transform.translate',
  'transform.rotate',
  'transform.resize',
  'mesh.knife',
  'mesh.bevel',
  'mesh.loopCut',
  'sculpt.stroke',
].map((operator) => ({
  operator,
  confirm: 'LMB',
  cancel: 'Esc',
  axisX: 'X',
  axisY: 'Y',
  axisZ: 'Z',
  numericEntry: true,
}));

const MODIFIER_ORDER = ['Ctrl', 'Alt', 'Shift', 'Cmd'];
const MODIFIER_ALIASES: Record<string, string> = {
  ctrl: 'Ctrl',
  control: 'Ctrl',
  alt: 'Alt',
  option: 'Alt',
  shift: 'Shift',
  cmd: 'Cmd',
  command: 'Cmd',
  meta: 'Cmd',
  super: 'Cmd',
  win: 'Cmd',
};
const KEY_ALIASES: Record<string, string> = {
  esc: 'Esc',
  escape: 'Esc',
  space: 'Space',
  spacebar: 'Space',
  del: 'Delete',
  return: 'Enter',
  wheelup: 'Wheel',
  wheeldown: 'Wheel',
  lmb: 'LMB',
  rmb: 'RMB',
  mmb: 'MMB',
  home: 'Home',
  tab: 'Tab',
  left: 'Left',
  right: 'Right',
  up: 'Up',
  down: 'Down',
  pagedown: 'PageDown',
  pageup: 'PageUp',
};

/** Normalise a chord string: modifier order Ctrl/Alt/Shift/Cmd,
 * canonical key names, single letters upper-cased. Returns '' for
 * junk (empty, modifier-only, over-long). */
export function normalizeChord(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const parts = raw
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0 || parts.length > 5) return '';
  const modifiers = new Set<string>();
  let key = '';
  for (const part of parts) {
    const modifier = MODIFIER_ALIASES[part.toLowerCase()];
    if (modifier) {
      modifiers.add(modifier);
      continue;
    }
    if (key) return '';
    const alias = KEY_ALIASES[part.toLowerCase()];
    if (alias) key = alias;
    else if (/^numpad.?$/i.test(part)) key = `Numpad${part.slice(6)}`;
    else if (/^f\d{1,2}$/i.test(part)) key = part.toUpperCase();
    else if (part.length === 1) key = part.toUpperCase();
    else if (/^[a-z][a-z0-9]*$/i.test(part) && part.length <= 12)
      key = part[0].toUpperCase() + part.slice(1);
    else return '';
  }
  if (!key) return '';
  const ordered = MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier));
  return [...ordered, key].join('+');
}

/** Numpad emulation: plain digits/dot become numpad keys. */
export function emulateNumpad(chord: string, enabled: boolean): string {
  if (!enabled) return chord;
  return chord.replace(/(^|\+)([0-9.])$/, (_match, prefix: string, key: string) =>
    key === '.' ? `${prefix}Numpad.` : `${prefix}Numpad${key}`,
  );
}

/** Emulate 3-button mouse: Alt+LMB acts as MMB (orbit), keeping
 * other modifiers. Returns the effective chord. */
export function emulateMouse(chord: string, enabled: boolean): string {
  if (!enabled || !chord.endsWith('LMB') || !chord.split('+').includes('Alt')) return chord;
  const parts = chord.split('+').filter((part) => part !== 'Alt' && part !== 'LMB');
  return normalizeChord([...parts, 'MMB'].join('+'));
}

/** Display form of a chord for menus/tooltips per OS preference. */
export function displayChord(chord: string, os: 'auto' | 'mac' | 'windows'): string {
  const mac = os === 'mac';
  return chord
    .split('+')
    .map((part) => {
      if (mac) {
        if (part === 'Cmd') return '⌘';
        if (part === 'Alt') return '⌥';
        if (part === 'Shift') return '⇧';
        if (part === 'Ctrl') return '⌃';
        return part;
      }
      if (part === 'Cmd') return 'Ctrl';
      return part;
    })
    .join(mac ? '' : '+');
}

function seedBindings(preset: BlenderKeymapPreset): BlenderKeyBinding[] {
  return BLENDER_SEED.map(([operator, label, context, chord], index) => ({
    id: `bind-${index + 1}`,
    operator,
    label,
    context,
    chord: preset === 'industryCompatible' ? (INDUSTRY_OVERRIDES[operator] ?? chord) : chord,
    enabled: true,
    builtin: true,
  }));
}

export function defaultInput(preset: BlenderKeymapPreset = 'blender'): BlenderInput {
  return {
    preset,
    bindings: seedBindings(preset),
    modalKeymaps: structuredClone(MODAL_SEED),
    preferences: {
      numpadEmulation: false,
      emulateThreeButtonMouse: false,
      selectMouse: 'left',
      dragThresholdPx: 3,
      tweakEvents: true,
      continuousGrab: false,
      tabletPressure: true,
      tabletTilt: true,
      touchOrbit: true,
      touchPan: true,
      touchZoom: true,
      touchRotate: true,
      tapSelect: true,
      spacebarAction: 'play',
      pieOnDrag: true,
      shortcutOs: 'auto',
    },
    palette: ['#e06c75', '#98c379', '#61afef', '#e5c07b', '#c678dd', '#56b6c2'],
    gammaAwareDisplay: true,
    eyedropperSample: '#61afef',
  };
}

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, number));
};
const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const asBool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;
export const normalizeHex = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  return match ? `#${match[1].toLowerCase()}` : '';
};

/** Junk-tolerant, identity-stable repair of document.input. */
export function normalizeInput(document: BlenderSceneDocument): BlenderInput {
  const raw = asRecord(document.input);
  const preset: BlenderKeymapPreset =
    raw.preset === 'industryCompatible' ? 'industryCompatible' : 'blender';
  const fallback = defaultInput(preset);
  const contexts = new Set<string>(INPUT_CATALOGUE.contexts);

  const seenIds = new Set<string>();
  const bindings: BlenderKeyBinding[] = [];
  const rawBindings = Array.isArray(raw.bindings) ? raw.bindings.slice(0, 512) : null;
  for (const entry of rawBindings ?? fallback.bindings) {
    const record = asRecord(entry);
    const operator = typeof record.operator === 'string' ? record.operator.slice(0, 100) : '';
    const chord = normalizeChord(record.chord);
    if (!operator || !chord) continue;
    let id = typeof record.id === 'string' && record.id ? record.id.slice(0, 100) : '';
    if (!id || seenIds.has(id)) id = `bind-${bindings.length + 1}-${operator}`;
    seenIds.add(id);
    bindings.push({
      id,
      operator,
      label:
        typeof record.label === 'string' && record.label
          ? record.label.slice(0, 120)
          : operator,
      context:
        typeof record.context === 'string' && contexts.has(record.context)
          ? record.context
          : 'global',
      chord,
      enabled: asBool(record.enabled, true),
      builtin: asBool(record.builtin, false),
    });
  }
  if (bindings.length === 0) bindings.push(...fallback.bindings);

  const modalKeymaps: BlenderModalKeymap[] = [];
  const rawModal = Array.isArray(raw.modalKeymaps) ? raw.modalKeymaps.slice(0, 64) : null;
  for (const entry of rawModal ?? fallback.modalKeymaps) {
    const record = asRecord(entry);
    const operator = typeof record.operator === 'string' ? record.operator.slice(0, 100) : '';
    if (!operator) continue;
    modalKeymaps.push({
      operator,
      confirm: normalizeChord(record.confirm) || 'LMB',
      cancel: normalizeChord(record.cancel) || 'Esc',
      axisX: normalizeChord(record.axisX) || 'X',
      axisY: normalizeChord(record.axisY) || 'Y',
      axisZ: normalizeChord(record.axisZ) || 'Z',
      numericEntry: asBool(record.numericEntry, true),
    });
  }
  if (modalKeymaps.length === 0) modalKeymaps.push(...fallback.modalKeymaps);

  const prefs = asRecord(raw.preferences);
  const base = fallback.preferences;
  const preferences: BlenderInput['preferences'] = {
    numpadEmulation: asBool(prefs.numpadEmulation, base.numpadEmulation),
    emulateThreeButtonMouse: asBool(prefs.emulateThreeButtonMouse, base.emulateThreeButtonMouse),
    selectMouse: prefs.selectMouse === 'right' ? 'right' : 'left',
    dragThresholdPx: clamp(prefs.dragThresholdPx, 0, 50, base.dragThresholdPx),
    tweakEvents: asBool(prefs.tweakEvents, base.tweakEvents),
    continuousGrab: asBool(prefs.continuousGrab, base.continuousGrab),
    tabletPressure: asBool(prefs.tabletPressure, base.tabletPressure),
    tabletTilt: asBool(prefs.tabletTilt, base.tabletTilt),
    touchOrbit: asBool(prefs.touchOrbit, base.touchOrbit),
    touchPan: asBool(prefs.touchPan, base.touchPan),
    touchZoom: asBool(prefs.touchZoom, base.touchZoom),
    touchRotate: asBool(prefs.touchRotate, base.touchRotate),
    tapSelect: asBool(prefs.tapSelect, base.tapSelect),
    spacebarAction:
      prefs.spacebarAction === 'tools' || prefs.spacebarAction === 'search'
        ? prefs.spacebarAction
        : 'play',
    pieOnDrag: asBool(prefs.pieOnDrag, base.pieOnDrag),
    shortcutOs:
      prefs.shortcutOs === 'mac' || prefs.shortcutOs === 'windows' ? prefs.shortcutOs : 'auto',
  };

  const palette: string[] = [];
  for (const entry of Array.isArray(raw.palette) ? raw.palette.slice(0, 64) : fallback.palette) {
    const hex = normalizeHex(entry);
    if (hex && !palette.includes(hex)) palette.push(hex);
  }

  const state: BlenderInput = {
    preset,
    bindings,
    modalKeymaps,
    preferences,
    palette: palette.length > 0 ? palette : fallback.palette,
    gammaAwareDisplay: asBool(raw.gammaAwareDisplay, true),
    eyedropperSample: normalizeHex(raw.eyedropperSample) || fallback.eyedropperSample,
  };
  document.input = state;
  return state;
}

/** Effective chord after numpad/mouse emulation preferences. */
export function effectiveChord(state: BlenderInput, chord: string): string {
  const normalized = normalizeChord(chord);
  if (!normalized) return '';
  return emulateMouse(
    emulateNumpad(normalized, state.preferences.numpadEmulation),
    state.preferences.emulateThreeButtonMouse,
  );
}

/** Resolve a chord in a context. Panel-focus scoping: an unfocused
 * scene panel resolves nothing. Context-specific beats global;
 * disabled bindings never win. Spacebar follows the preference. */
export function resolveChord(
  state: BlenderInput,
  chord: string,
  context: string,
  panelFocused: boolean,
): BlenderKeyBinding | null {
  if (!panelFocused) return null;
  const effective = effectiveChord(state, chord);
  if (!effective) return null;
  if (effective === 'Space' && context !== 'animation') {
    const action = state.preferences.spacebarAction;
    return {
      id: 'spacebar-preference',
      operator:
        action === 'play' ? 'anim.play' : action === 'tools' ? 'wm.toolbar' : 'wm.searchMenu',
      label: `Spacebar: ${action}`,
      context,
      chord: 'Space',
      enabled: true,
      builtin: true,
    };
  }
  const candidates = state.bindings.filter(
    (binding) => binding.enabled && binding.chord === effective,
  );
  return (
    candidates.find((binding) => binding.context === context) ??
    candidates.find((binding) => binding.context === 'global') ??
    null
  );
}

export interface InputConflict {
  chord: string;
  kind: 'duplicate' | 'shell';
  detail: string;
}

/** Duplicate chords within one context + shell collisions. Cmd and
 * Ctrl are treated as the same slot for shell comparison, matching
 * how the shell registry maps them per OS. */
export function inputConflicts(state: BlenderInput): InputConflict[] {
  const conflicts: InputConflict[] = [];
  const bySlot = new Map<string, BlenderKeyBinding[]>();
  for (const binding of state.bindings) {
    if (!binding.enabled) continue;
    const slot = `${binding.context}|${binding.chord}`;
    bySlot.set(slot, [...(bySlot.get(slot) ?? []), binding]);
  }
  for (const [slot, group] of bySlot) {
    if (group.length > 1) {
      conflicts.push({
        chord: slot.split('|')[1],
        kind: 'duplicate',
        detail: `${group.map((binding) => binding.operator).join(', ')} in ${group[0].context}`,
      });
    }
  }
  const shellSlot = (chord: string) => chord.replace('Cmd', 'Ctrl');
  for (const shell of INPUT_CATALOGUE.shellBindings) {
    for (const binding of state.bindings) {
      if (binding.enabled && shellSlot(binding.chord) === shellSlot(shell.chord)) {
        conflicts.push({
          chord: binding.chord,
          kind: 'shell',
          detail: `${binding.operator} shadows ${shell.owner} (${shell.chord})`,
        });
      }
    }
  }
  return conflicts;
}

/** Search bindings by operator, label or chord (case-insensitive). */
export function searchBindings(state: BlenderInput, query: string): BlenderKeyBinding[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return state.bindings;
  return state.bindings.filter(
    (binding) =>
      binding.operator.toLowerCase().includes(needle) ||
      binding.label.toLowerCase().includes(needle) ||
      binding.chord.toLowerCase().includes(needle) ||
      binding.context.toLowerCase().includes(needle),
  );
}

export function exportKeymap(state: BlenderInput): string {
  return JSON.stringify(
    {
      format: 'dockflow-blender-keymap',
      version: 1,
      preset: state.preset,
      bindings: state.bindings,
      modalKeymaps: state.modalKeymaps,
      preferences: state.preferences,
    },
    null,
    2,
  );
}

/** Parse + validate an exported keymap. Throws with a plain reason. */
export function parseKeymap(source: string): Partial<BlenderInput> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new Error('Keymap import is not valid JSON');
  }
  const record = asRecord(parsed);
  if (record.format !== 'dockflow-blender-keymap' || !Array.isArray(record.bindings)) {
    throw new Error('Keymap import needs format dockflow-blender-keymap with bindings');
  }
  return record as Partial<BlenderInput>;
}

/* Numeric field expressions ---------------------------------------- */

const UNIT_FACTORS: Record<string, number> = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
  km: 1000,
  in: 0.0254,
  ft: 0.3048,
  deg: Math.PI / 180,
  rad: 1,
};
const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  min: Math.min,
  max: Math.max,
};

export interface NumericExpressionResult {
  value: number;
  isDriver: boolean;
  unit: string;
}

/** Safe recursive-descent evaluator for numeric fields: arithmetic,
 * ^ power, whitelisted functions, pi/e, length/angle units, and the
 * driver `#` prefix. Never eval; throws with a plain reason. */
export function evaluateNumericExpression(source: string): NumericExpressionResult {
  let text = source.trim();
  const isDriver = text.startsWith('#');
  if (isDriver) text = text.slice(1).trim();
  if (!text || text.length > 200) throw new Error('Empty numeric expression');
  let unit = '';
  let trailingFactor = 1;
  const unitMatch = /\s(mm|cm|km|in|ft|deg|rad|m)\s*$/.exec(text);
  if (unitMatch && /[)\d]$/.test(text.slice(0, unitMatch.index).trimEnd())) {
    unit = unitMatch[1];
    trailingFactor = UNIT_FACTORS[unit];
    text = text.slice(0, unitMatch.index).trim();
  }
  let pos = 0;
  const peek = () => text[pos] ?? '';
  const skipSpace = () => {
    while (text[pos] === ' ') pos += 1;
  };
  const parseExpression = (): number => {
    let value = parseTerm();
    for (;;) {
      skipSpace();
      if (peek() === '+') {
        pos += 1;
        value += parseTerm();
      } else if (peek() === '-') {
        pos += 1;
        value -= parseTerm();
      } else return value;
    }
  };
  const parseTerm = (): number => {
    let value = parsePower();
    for (;;) {
      skipSpace();
      if (peek() === '*') {
        pos += 1;
        value *= parsePower();
      } else if (peek() === '/') {
        pos += 1;
        const divisor = parsePower();
        if (divisor === 0) throw new Error('Division by zero');
        value /= divisor;
      } else if (peek() === '%') {
        pos += 1;
        value %= parsePower();
      } else return value;
    }
  };
  const parsePower = (): number => {
    const base = parseUnary();
    skipSpace();
    if (peek() === '^') {
      pos += 1;
      return base ** parsePower();
    }
    return base;
  };
  const parseUnary = (): number => {
    skipSpace();
    if (peek() === '-') {
      pos += 1;
      return -parseUnary();
    }
    if (peek() === '+') {
      pos += 1;
      return parseUnary();
    }
    return parseAtom();
  };
  const parseAtom = (): number => {
    skipSpace();
    if (peek() === '(') {
      pos += 1;
      const value = parseExpression();
      skipSpace();
      if (peek() !== ')') throw new Error('Missing closing parenthesis');
      pos += 1;
      return value;
    }
    const numberMatch = /^\d+(?:\.\d+)?(?:e[+-]?\d+)?/i.exec(text.slice(pos));
    if (numberMatch) {
      pos += numberMatch[0].length;
      const inlineUnit = /^(mm|cm|km|in|ft|deg|rad|m)\b/.exec(text.slice(pos));
      if (inlineUnit) {
        pos += inlineUnit[0].length;
        if (!unit) unit = inlineUnit[1];
        return Number(numberMatch[0]) * UNIT_FACTORS[inlineUnit[1]];
      }
      return Number(numberMatch[0]);
    }
    const nameMatch = /^[a-z]+/i.exec(text.slice(pos));
    if (nameMatch) {
      const name = nameMatch[0].toLowerCase();
      pos += nameMatch[0].length;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      const fn = FUNCTIONS[name];
      if (!fn) throw new Error(`Unknown name in expression: ${name}`);
      skipSpace();
      if (peek() !== '(') throw new Error(`Function ${name} needs parentheses`);
      pos += 1;
      const args: number[] = [parseExpression()];
      skipSpace();
      while (peek() === ',') {
        pos += 1;
        args.push(parseExpression());
        skipSpace();
      }
      if (peek() !== ')') throw new Error('Missing closing parenthesis');
      pos += 1;
      return fn(...args);
    }
    throw new Error(`Unexpected character in expression: ${peek() || 'end'}`);
  };
  const value = parseExpression() * trailingFactor;
  skipSpace();
  if (pos < text.length) throw new Error(`Trailing input in expression: ${text.slice(pos)}`);
  if (!Number.isFinite(value)) throw new Error('Expression result is not finite');
  return { value, isDriver, unit };
}

/** Drag-scrub a number field: shift = precision (0.1×), ctrl = step
 * snapping. Backspace reset is `resetScrubValue`. */
export function scrubValue(
  start: number,
  deltaPx: number,
  options: { shift?: boolean; ctrl?: boolean; step?: number; perPixel?: number } = {},
): number {
  const perPixel = options.perPixel ?? 0.01;
  const scale = options.shift ? 0.1 : 1;
  let value = start + deltaPx * perPixel * scale;
  if (options.ctrl) {
    const step = options.step ?? 0.1;
    value = Math.round(value / step) * step;
  }
  return Math.round(value * 1e10) / 1e10;
}

export const resetScrubValue = (defaultValue: number): number => defaultValue;

/* Colour fields ----------------------------------------------------- */

export interface ColorReadout {
  hex: string;
  rgb: [number, number, number];
  hsv: [number, number, number];
  hsl: [number, number, number];
  linear: [number, number, number];
}

export function hexToRgb(hex: string): [number, number, number] {
  const normalized = normalizeHex(hex) || '#000000';
  return [
    Number.parseInt(normalized.slice(1, 3), 16) / 255,
    Number.parseInt(normalized.slice(3, 5), 16) / 255,
    Number.parseInt(normalized.slice(5, 7), 16) / 255,
  ];
}

export function rgbToHex(rgb: [number, number, number]): string {
  const channel = (value: number) =>
    Math.round(clamp(value, 0, 1, 0) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${rgb.map(channel).join('')}`;
}

const srgbToLinear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const linearToSrgb = (value: number) =>
  value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;

export function colorReadout(hex: string, gammaAware: boolean): ColorReadout {
  const rgb = hexToRgb(hex);
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  if (delta > 0) {
    if (max === r) hue = 60 * (((g - b) / delta) % 6);
    else if (max === g) hue = 60 * ((b - r) / delta + 2);
    else hue = 60 * ((r - g) / delta + 4);
  }
  if (hue < 0) hue += 360;
  const saturationHsv = max === 0 ? 0 : delta / max;
  const lightness = (max + min) / 2;
  const saturationHsl =
    delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1) || 1);
  const linear = rgb.map(srgbToLinear) as [number, number, number];
  return {
    hex: normalizeHex(hex) || '#000000',
    rgb,
    hsv: [hue, saturationHsv, max],
    hsl: [hue, saturationHsl, lightness],
    linear: gammaAware ? linear : rgb,
  };
}

export function hsvToHex(hue: number, saturation: number, value: number): string {
  const h = ((hue % 360) + 360) % 360;
  const c = value * saturation;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = value - c;
  const sector: [number, number, number] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return rgbToHex([sector[0] + m, sector[1] + m, sector[2] + m]);
}

export const gammaEncodeHex = (hex: string): string =>
  rgbToHex(hexToRgb(hex).map(linearToSrgb) as [number, number, number]);

/** Readout for panel + inputEvaluate. */
export function inputReadout(
  document: BlenderSceneDocument,
  options: { query?: string; chord?: string; context?: string; expression?: string } = {},
) {
  const state = normalizeInput(document);
  const context = options.context ?? 'global';
  let numeric: NumericExpressionResult | { error: string } | null = null;
  if (options.expression) {
    try {
      numeric = evaluateNumericExpression(options.expression);
    } catch (error) {
      numeric = { error: error instanceof Error ? error.message : 'Expression failed' };
    }
  }
  return {
    preset: state.preset,
    bindingCount: state.bindings.length,
    enabledCount: state.bindings.filter((binding) => binding.enabled).length,
    contexts: INPUT_CATALOGUE.contexts,
    search: searchBindings(state, options.query ?? '')
      .slice(0, 64)
      .map((binding) => ({
        ...binding,
        display: displayChord(binding.chord, state.preferences.shortcutOs),
      })),
    resolved: options.chord
      ? resolveChord(state, options.chord, context, true)
      : null,
    resolvedUnfocused: options.chord
      ? resolveChord(state, options.chord, context, false)
      : null,
    conflicts: inputConflicts(state),
    modalKeymaps: state.modalKeymaps,
    preferences: state.preferences,
    numeric,
    color: colorReadout(state.eyedropperSample, state.gammaAwareDisplay),
    palette: state.palette,
  };
}

import type {
  BlenderAction,
  BlenderAnimationData,
  BlenderDriver,
  BlenderEasing,
  BlenderFCurve,
  BlenderKeyframe,
  BlenderSceneDocument,
} from './scene-types';

/** Animation engine (slice 31, §13): F-curves, actions, NLA, drivers,
 * markers, shape keys, keying sets, bake. Pure + deterministic;
 * contract docs/plans/blender-animation.md. */

export const ANIMATION_CATALOGUE = {
  keyframeTypes: ['keyframe', 'breakdown', 'extreme', 'jitter', 'movingHold'],
  interpolations: ['constant', 'linear', 'bezier'],
  easings: [
    'auto',
    'sine',
    'quad',
    'cubic',
    'quart',
    'quint',
    'expo',
    'circ',
    'back',
    'bounce',
    'elastic',
  ],
  handleTypes: ['free', 'aligned', 'vector', 'auto', 'autoClamped'],
  modifiers: ['generator', 'builtIn', 'cycles', 'noise', 'limits', 'stepped'],
  driverTypes: ['scripted', 'averaged', 'sum', 'min', 'max'],
  nlaBlends: ['replace', 'combine', 'add', 'subtract', 'multiply'],
  keyingSets: [
    'location',
    'rotation',
    'scaling',
    'locRot',
    'locRotScale',
    'wholeCharacter',
    'selectedBones',
  ],
} as const;

let counter = 0;
const uid = (prefix: string) => {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
};
const finite = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));

export function defaultAnimation(): BlenderAnimationData {
  return {
    frameStart: 1,
    frameEnd: 250,
    frameStep: 1,
    fps: 24,
    previewStart: 1,
    previewEnd: 250,
    usePreviewRange: false,
    timeRemapOld: 100,
    timeRemapNew: 100,
    autoKey: false,
    autoKeyMode: 'addReplace',
    autoKeyOnlyActiveSet: false,
    activeKeyingSetId: 'locRotScale',
    actions: [],
    drivers: [],
    nlaTracks: [],
    markers: [],
    shapeKeys: [],
    keyingSets: [],
  };
}

export function normalizeAnimation(document: BlenderSceneDocument): BlenderAnimationData {
  const raw = (document.animation ?? {}) as Partial<BlenderAnimationData>;
  const data: BlenderAnimationData = { ...defaultAnimation(), ...raw };
  data.frameStart = Math.round(finite(data.frameStart, 1));
  data.frameEnd = Math.max(data.frameStart, Math.round(finite(data.frameEnd, 250)));
  data.frameStep = Math.max(1, Math.round(finite(data.frameStep, 1)));
  data.fps = clamp(finite(data.fps, 24), 1, 240);
  data.previewStart = Math.round(finite(data.previewStart, data.frameStart));
  data.previewEnd = Math.max(data.previewStart, Math.round(finite(data.previewEnd, data.frameEnd)));
  data.timeRemapOld = Math.max(1, finite(data.timeRemapOld, 100));
  data.timeRemapNew = Math.max(1, finite(data.timeRemapNew, 100));
  data.actions = Array.isArray(data.actions) ? data.actions : [];
  const seen = new Set<string>();
  for (const action of data.actions) {
    action.id = action.id && !seen.has(action.id) ? action.id : uid('action');
    seen.add(action.id);
    action.name = String(action.name || 'Action').slice(0, 200);
    action.curves = Array.isArray(action.curves) ? action.curves : [];
    for (const curve of action.curves) normalizeCurve(curve);
  }
  if (!data.actions.some((action) => action.id === data.activeActionId)) {
    data.activeActionId = data.actions[0]?.id;
  }
  data.drivers = Array.isArray(data.drivers) ? data.drivers : [];
  data.nlaTracks = Array.isArray(data.nlaTracks) ? data.nlaTracks : [];
  for (const track of data.nlaTracks) {
    track.strips = (Array.isArray(track.strips) ? track.strips : []).map((strip) => ({
      ...strip,
      start: finite(strip.start, 1),
      end: Math.max(finite(strip.start, 1), finite(strip.end, 1)),
      actionStart: finite(strip.actionStart, 1),
      actionEnd: finite(strip.actionEnd, 1),
      influence: clamp(finite(strip.influence, 1), 0, 1),
      repeat: Math.max(0.01, finite(strip.repeat, 1)),
      scale: Math.max(0.01, finite(strip.scale, 1)),
    }));
  }
  data.markers = (Array.isArray(data.markers) ? data.markers : [])
    .map((marker) => ({ ...marker, frame: Math.round(finite(marker.frame, 1)) }))
    .sort((a, b) => a.frame - b.frame);
  data.shapeKeys = (Array.isArray(data.shapeKeys) ? data.shapeKeys : []).map((key) => ({
    ...key,
    value: clamp(finite(key.value, 0), 0, 1),
    offsets: Array.isArray(key.offsets) ? key.offsets : [],
  }));
  data.keyingSets = Array.isArray(data.keyingSets) ? data.keyingSets : [];
  document.animation = data;
  return data;
}

function normalizeCurve(curve: BlenderFCurve): void {
  curve.id = curve.id || uid('curve');
  curve.dataPath = String(curve.dataPath || '').slice(0, 300);
  curve.arrayIndex = clamp(Math.round(finite(curve.arrayIndex, 0)), 0, 15);
  curve.keyframes = (Array.isArray(curve.keyframes) ? curve.keyframes : [])
    .map((key) => ({
      ...key,
      frame: finite(key.frame, 1),
      value: finite(key.value, 0),
      handleLeft: [
        finite(key.handleLeft?.[0], finite(key.frame, 1) - 1),
        finite(key.handleLeft?.[1], finite(key.value, 0)),
      ] as [number, number],
      handleRight: [
        finite(key.handleRight?.[0], finite(key.frame, 1) + 1),
        finite(key.handleRight?.[1], finite(key.value, 0)),
      ] as [number, number],
    }))
    .sort((a, b) => a.frame - b.frame)
    .filter((key, index, all) => index === 0 || key.frame !== all[index - 1]?.frame);
  curve.modifiers = Array.isArray(curve.modifiers) ? curve.modifiers : [];
}

/** Easing equations (Blender/Penner), t in [0,1]. */
export function easeValue(easing: BlenderEasing, mode: string, t: number): number {
  const x = clamp(t, 0, 1);
  const apply = (fn: (v: number) => number) =>
    mode === 'out'
      ? 1 - fn(1 - x)
      : mode === 'inOut'
        ? x < 0.5
          ? fn(x * 2) / 2
          : 1 - fn((1 - x) * 2) / 2
        : fn(x);
  switch (easing) {
    case 'sine':
      return apply((v) => 1 - Math.cos((v * Math.PI) / 2));
    case 'quad':
      return apply((v) => v * v);
    case 'cubic':
      return apply((v) => v ** 3);
    case 'quart':
      return apply((v) => v ** 4);
    case 'quint':
      return apply((v) => v ** 5);
    case 'expo':
      return apply((v) => (v === 0 ? 0 : 2 ** (10 * (v - 1))));
    case 'circ':
      return apply((v) => 1 - Math.sqrt(1 - v * v));
    case 'back':
      return apply((v) => v * v * (2.70158 * v - 1.70158));
    case 'bounce': {
      const bounceOut = (v: number) => {
        if (v < 1 / 2.75) return 7.5625 * v * v;
        if (v < 2 / 2.75) return 7.5625 * (v - 1.5 / 2.75) ** 2 + 0.75;
        if (v < 2.5 / 2.75) return 7.5625 * (v - 2.25 / 2.75) ** 2 + 0.9375;
        return 7.5625 * (v - 2.625 / 2.75) ** 2 + 0.984375;
      };
      return mode === 'in'
        ? 1 - bounceOut(1 - x)
        : mode === 'inOut'
          ? x < 0.5
            ? (1 - bounceOut(1 - 2 * x)) / 2
            : (1 + bounceOut(2 * x - 1)) / 2
          : bounceOut(x);
    }
    case 'elastic':
      return apply((v) =>
        v === 0 || v === 1
          ? v
          : -(2 ** (10 * (v - 1))) * Math.sin(((v - 1) * 10 - 0.75) * ((2 * Math.PI) / 3)),
      );
    default:
      return x;
  }
}

function bezierY(a: BlenderKeyframe, b: BlenderKeyframe, frame: number): number {
  // Solve cubic x(t)=frame (Newton + bisection fallback), return y(t).
  const x0 = a.frame,
    x1 = a.handleRight[0],
    x2 = b.handleLeft[0],
    x3 = b.frame;
  const y0 = a.value,
    y1 = a.handleRight[1],
    y2 = b.handleLeft[1],
    y3 = b.value;
  const cubic = (p0: number, p1: number, p2: number, p3: number, t: number) =>
    (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3;
  let lo = 0,
    hi = 1,
    t = clamp((frame - x0) / Math.max(1e-9, x3 - x0), 0, 1);
  for (let i = 0; i < 32; i += 1) {
    const x = cubic(x0, x1, x2, x3, t);
    if (Math.abs(x - frame) < 1e-7) break;
    if (x < frame) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return cubic(y0, y1, y2, y3, t);
}

export function evaluateCurve(curve: BlenderFCurve, frame: number): number {
  const keys = curve.keyframes;
  if (!keys.length) return applyModifiers(curve, frame, 0);
  const first = keys[0] as BlenderKeyframe;
  const last = keys[keys.length - 1] as BlenderKeyframe;
  let value: number;
  if (frame <= first.frame) {
    value =
      curve.extrapolation === 'linear' && keys.length > 1
        ? first.value +
          (((keys[1] as BlenderKeyframe).value - first.value) /
            Math.max(1e-9, (keys[1] as BlenderKeyframe).frame - first.frame)) *
            (frame - first.frame)
        : first.value;
  } else if (frame >= last.frame) {
    const prev = keys[keys.length - 2];
    value =
      curve.extrapolation === 'linear' && prev
        ? last.value +
          ((last.value - prev.value) / Math.max(1e-9, last.frame - prev.frame)) *
            (frame - last.frame)
        : last.value;
  } else {
    const index = keys.findIndex((key) => key.frame > frame) - 1;
    const a = keys[index] as BlenderKeyframe;
    const b = keys[index + 1] as BlenderKeyframe;
    const t = (frame - a.frame) / (b.frame - a.frame);
    if (a.interpolation === 'constant') value = a.value;
    else if (a.interpolation === 'bezier' && a.easing === 'auto') value = bezierY(a, b, frame);
    else value = a.value + (b.value - a.value) * easeValue(a.easing, a.easingMode, t);
  }
  return applyModifiers(curve, frame, value);
}

function applyModifiers(curve: BlenderFCurve, frame: number, input: number): number {
  let value = input;
  for (const modifier of curve.modifiers) {
    if (modifier.mute) continue;
    const p = modifier.params ?? [];
    switch (modifier.type) {
      case 'generator': {
        let sum = 0;
        p.forEach((coef, i) => {
          sum += finite(coef, 0) * frame ** i;
        });
        value = modifier.mode === 'additive' ? value + sum : sum;
        break;
      }
      case 'builtIn': {
        const amp = finite(p[0], 1),
          phase = finite(p[1], 0);
        const wave = modifier.mode === 'cosine' ? Math.cos(frame + phase) : Math.sin(frame + phase);
        value = modifier.mode?.endsWith('Additive') ? value + amp * wave : amp * wave;
        break;
      }
      case 'cycles': {
        const keys = curve.keyframes;
        if (keys.length > 1) {
          const start = (keys[0] as BlenderKeyframe).frame;
          const span = (keys[keys.length - 1] as BlenderKeyframe).frame - start;
          if (span > 0 && (frame < start || frame > start + span)) {
            const wrapped = start + ((((frame - start) % span) + span) % span);
            const base: BlenderFCurve = { ...curve, modifiers: [] };
            value = evaluateCurve(base, wrapped);
          }
        }
        break;
      }
      case 'noise': {
        const scale = Math.max(0.001, finite(p[0], 1)),
          strength = finite(p[1], 1);
        const offset = finite(p[2], 0),
          seed = finite(p[3], 0);
        const n = Math.sin((frame * scale + offset) * 12.9898 + seed * 78.233) * 43758.5453;
        value += ((n - Math.floor(n)) * 2 - 1) * strength;
        break;
      }
      case 'limits':
        value = clamp(value, finite(p[2], -Infinity), finite(p[3], Infinity));
        break;
      case 'stepped': {
        const size = Math.max(1, finite(p[0], 2)),
          offset = finite(p[1], 0);
        const stepped = Math.floor((frame - offset) / size) * size + offset;
        value = evaluateCurve(
          { ...curve, modifiers: curve.modifiers.filter((m) => m !== modifier) },
          stepped,
        );
        break;
      }
    }
  }
  return value;
}

export const BUILTIN_KEYING_SETS: Record<string, string[]> = {
  location: ['transform.position'],
  rotation: ['transform.rotation'],
  scaling: ['transform.scale'],
  locRot: ['transform.position', 'transform.rotation'],
  locRotScale: ['transform.position', 'transform.rotation', 'transform.scale'],
  wholeCharacter: ['transform.position', 'transform.rotation', 'transform.scale'],
  selectedBones: ['pose'],
};

function objectValue(document: BlenderSceneDocument, dataPath: string, arrayIndex: number): number {
  const match = /^objects\.([^.]+)\.transform\.(position|rotation|scale)$/.exec(dataPath);
  if (match) {
    const object = document.objects.find(
      (entry) => entry.id === match[1] || entry.name === match[1],
    );
    return object ? finite(object.transform[match[2] as 'position'][arrayIndex], 0) : 0;
  }
  const shape = /^shapeKeys\.([^.]+)\.value$/.exec(dataPath);
  if (shape) return document.animation?.shapeKeys.find((key) => key.id === shape[1])?.value ?? 0;
  return 0;
}

function ensureAction(data: BlenderAnimationData, name = 'Action'): BlenderAction {
  let action = data.actions.find((entry) => entry.id === data.activeActionId);
  if (!action) {
    action = { id: uid('action'), name, fakeUser: false, stashed: false, slot: '', curves: [] };
    data.actions.push(action);
    data.activeActionId = action.id;
  }
  return action;
}

function upsertKey(
  action: BlenderAction,
  dataPath: string,
  arrayIndex: number,
  frame: number,
  value: number,
  replaceOnly: boolean,
): boolean {
  let curve = action.curves.find(
    (entry) => entry.dataPath === dataPath && entry.arrayIndex === arrayIndex,
  );
  if (!curve) {
    if (replaceOnly) return false;
    curve = {
      id: uid('curve'),
      dataPath,
      arrayIndex,
      group: '',
      mute: false,
      extrapolation: 'constant',
      keyframes: [],
      modifiers: [],
    };
    action.curves.push(curve);
  }
  const existing = curve.keyframes.find((key) => key.frame === frame);
  if (existing) existing.value = value;
  else if (!replaceOnly || curve.keyframes.length) {
    curve.keyframes.push({
      frame,
      value,
      type: 'keyframe',
      interpolation: 'bezier',
      easing: 'auto',
      easingMode: 'inOut',
      handleLeft: [frame - 1, value],
      handleRight: [frame + 1, value],
      handleType: 'autoClamped',
    });
    curve.keyframes.sort((a, b) => a.frame - b.frame);
  } else return false;
  return true;
}

/** Safe driver expression: numbers, vars, frame/pi, + - * / % ** ( ),
 * whitelisted math functions. Parsed, never eval'd. */
export function evaluateExpression(expression: string, vars: Record<string, number>): number {
  const tokens =
    expression.match(/\d+\.?\d*(?:e[+-]?\d+)?|[A-Za-z_][A-Za-z0-9_]*|\*\*|[-+*/%(),]/gi) ?? [];
  let pos = 0;
  const fns: Record<string, (...args: number[]) => number> = {
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    asin: Math.asin,
    acos: Math.acos,
    atan: Math.atan,
    atan2: Math.atan2,
    sqrt: Math.sqrt,
    abs: Math.abs,
    floor: Math.floor,
    ceil: Math.ceil,
    round: Math.round,
    exp: Math.exp,
    log: Math.log,
    min: Math.min,
    max: Math.max,
    pow: Math.pow,
    radians: (v) => (v * Math.PI) / 180,
    degrees: (v) => (v * 180) / Math.PI,
  };
  const peek = () => tokens[pos];
  function parseExpr(): number {
    let value = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = tokens[pos++];
      const rhs = parseTerm();
      value = op === '+' ? value + rhs : value - rhs;
    }
    return value;
  }
  function parseTerm(): number {
    let value = parseFactor();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = tokens[pos++];
      const rhs = parseFactor();
      value = op === '*' ? value * rhs : op === '/' ? value / rhs : value % rhs;
    }
    return value;
  }
  function parseFactor(): number {
    let value = parseAtom();
    if (peek() === '**') {
      pos += 1;
      value = value ** parseFactor();
    }
    return value;
  }
  function parseAtom(): number {
    const token = tokens[pos++];
    if (token === undefined) throw new Error('Unexpected end of driver expression');
    if (token === '-') return -parseAtom();
    if (token === '+') return parseAtom();
    if (token === '(') {
      const value = parseExpr();
      if (tokens[pos++] !== ')') throw new Error('Missing ) in driver expression');
      return value;
    }
    if (/^\d/.test(token)) return Number(token);
    if (peek() === '(') {
      const fn = fns[token.toLowerCase()];
      if (!fn) throw new Error(`Unknown driver function ${token}`);
      pos += 1;
      const args: number[] = [];
      if (peek() !== ')') {
        args.push(parseExpr());
        while (peek() === ',') {
          pos += 1;
          args.push(parseExpr());
        }
      }
      if (tokens[pos++] !== ')') throw new Error('Missing ) in driver expression');
      return fn(...args);
    }
    if (token in vars) return vars[token] as number;
    if (token === 'pi') return Math.PI;
    throw new Error(`Unknown driver variable ${token}`);
  }
  const result = parseExpr();
  if (pos !== tokens.length) throw new Error('Trailing tokens in driver expression');
  return finite(result, 0);
}

function driverValue(document: BlenderSceneDocument, driver: BlenderDriver, frame: number): number {
  const values = driver.variables.map((variable) => {
    if (variable.type === 'distance') {
      const a = document.objects.find((o) => o.id === variable.objectId)?.transform.position ?? [
        0, 0, 0,
      ];
      const b = document.objects.find((o) => o.id === variable.targetObjectId)?.transform
        .position ?? [0, 0, 0];
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    }
    if (variable.type === 'rotationalDifference') {
      const a = document.objects.find((o) => o.id === variable.objectId)?.transform.rotation ?? [
        0, 0, 0,
      ];
      const b = document.objects.find((o) => o.id === variable.targetObjectId)?.transform
        .rotation ?? [0, 0, 0];
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    }
    if (variable.type === 'contextProperty' && variable.dataPath === 'frame') return frame;
    const path = variable.dataPath.startsWith('objects.')
      ? variable.dataPath
      : `objects.${variable.objectId ?? ''}.${variable.dataPath}`;
    return objectValue(document, path, variable.arrayIndex);
  });
  const vars: Record<string, number> = { frame };
  driver.variables.forEach((variable, i) => {
    vars[variable.name] = values[i] ?? 0;
  });
  switch (driver.type) {
    case 'averaged':
      return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    case 'sum':
      return values.reduce((a, b) => a + b, 0);
    case 'min':
      return values.length ? Math.min(...values) : 0;
    case 'max':
      return values.length ? Math.max(...values) : 0;
    default:
      return evaluateExpression(driver.expression || '0', vars);
  }
}

export interface AnimationEvaluation {
  frame: number;
  remappedFrame: number;
  values: Record<string, number>;
  markers: string[];
  previousKeyframe: number | null;
  nextKeyframe: number | null;
  warnings: string[];
}

export function evaluateAnimation(
  document: BlenderSceneDocument,
  frame: number,
): AnimationEvaluation {
  const data = normalizeAnimation(document);
  const remapped = frame * (data.timeRemapNew / data.timeRemapOld);
  const values: Record<string, number> = {};
  const warnings: string[] = [];
  const keyOf = (curve: BlenderFCurve) => `${curve.dataPath}[${curve.arrayIndex}]`;
  const action = data.actions.find((entry) => entry.id === data.activeActionId);
  for (const curve of action?.curves ?? []) {
    if (!curve.mute) values[keyOf(curve)] = evaluateCurve(curve, remapped);
  }
  // NLA over the active action, bottom track first; solo wins.
  const tracks = data.nlaTracks.some((track) => track.solo)
    ? data.nlaTracks.filter((track) => track.solo)
    : data.nlaTracks.filter((track) => !track.mute);
  for (const track of tracks) {
    for (const strip of track.strips) {
      if (strip.mute) continue;
      const stripAction = data.actions.find((entry) => entry.id === strip.actionId);
      if (!stripAction) {
        warnings.push(`NLA strip ${strip.name}: missing action`);
        continue;
      }
      let local: number | null = null;
      if (remapped >= strip.start && remapped <= strip.end) {
        const span = Math.max(1e-9, strip.end - strip.start);
        let t = ((remapped - strip.start) / span) * strip.repeat;
        t = t - Math.floor(t);
        if (strip.reverse) t = 1 - t;
        local = strip.actionStart + t * (strip.actionEnd - strip.actionStart) * strip.scale;
      } else if (
        strip.extrapolation === 'hold' ||
        (strip.extrapolation === 'holdForward' && remapped > strip.end)
      ) {
        local = remapped < strip.start ? strip.actionStart : strip.actionEnd;
      }
      if (local === null) continue;
      for (const curve of stripAction.curves) {
        if (curve.mute) continue;
        const stripValue = evaluateCurve(curve, local);
        const base =
          values[keyOf(curve)] ?? objectValue(document, curve.dataPath, curve.arrayIndex);
        const blended =
          strip.blend === 'add'
            ? base + stripValue
            : strip.blend === 'subtract'
              ? base - stripValue
              : strip.blend === 'multiply'
                ? base * stripValue
                : strip.blend === 'combine'
                  ? (base + stripValue) / 2
                  : stripValue;
        values[keyOf(curve)] = base + (blended - base) * strip.influence;
      }
    }
  }
  for (const driver of data.drivers) {
    if (driver.mute) continue;
    try {
      values[`${driver.dataPath}[${driver.arrayIndex}]`] = driverValue(document, driver, remapped);
    } catch (error) {
      warnings.push(
        `Driver ${driver.dataPath}: ${error instanceof Error ? error.message : 'failed'}`,
      );
    }
  }
  const keyFrames = [
    ...new Set((action?.curves ?? []).flatMap((curve) => curve.keyframes.map((key) => key.frame))),
  ].sort((a, b) => a - b);
  return {
    frame,
    remappedFrame: remapped,
    values,
    markers: data.markers
      .filter((marker) => marker.frame === Math.round(frame))
      .map((marker) => marker.name),
    previousKeyframe: [...keyFrames].reverse().find((f) => f < frame) ?? null,
    nextKeyframe: keyFrames.find((f) => f > frame) ?? null,
    warnings,
  };
}

export type AnimationOperator =
  | 'updateSettings'
  | 'insertKeyframe'
  | 'deleteKeys'
  | 'moveKeys'
  | 'scaleKeys'
  | 'snapKeys'
  | 'cleanKeys'
  | 'sampleKeys'
  | 'decimateKeys'
  | 'duplicateKeys'
  | 'addAction'
  | 'duplicateAction'
  | 'setActiveAction'
  | 'stashAction'
  | 'pushDownAction'
  | 'addCurve'
  | 'deleteCurve'
  | 'addModifier'
  | 'addDriver'
  | 'deleteDriver'
  | 'addNlaTrack'
  | 'addNlaStrip'
  | 'updateNlaTrack'
  | 'addMarker'
  | 'deleteMarker'
  | 'addShapeKey'
  | 'updateShapeKey'
  | 'mirrorShapeKey'
  | 'bakeAction'
  | 'addKeyingSet';

export interface AnimationOperatorOptions {
  objectId?: string | undefined;
  actionId?: string | undefined;
  curveId?: string | undefined;
  driverId?: string | undefined;
  trackId?: string | undefined;
  markerId?: string | undefined;
  shapeKeyId?: string | undefined;
  name?: string | undefined;
  frame?: number | undefined;
  amount?: number | undefined;
  keyingSetId?: string | undefined;
  dataPath?: string | undefined;
  arrayIndex?: number | undefined;
  value?: number | undefined;
  settings?: Partial<BlenderAnimationData> | undefined;
  modifierType?: string | undefined;
  driver?: Partial<BlenderDriver> | undefined;
  strip?: Record<string, unknown> | undefined;
  shapeKey?: { value?: number; mute?: boolean; pin?: boolean } | undefined;
}

export function applyAnimationOperator(
  document: BlenderSceneDocument,
  operator: AnimationOperator,
  options: AnimationOperatorOptions = {},
): { message: string; evaluation?: AnimationEvaluation } {
  const data = normalizeAnimation(document);
  const frame = finite(options.frame, data.frameStart);
  const action = () =>
    data.actions.find((entry) => entry.id === (options.actionId ?? data.activeActionId)) ??
    ensureAction(data);
  switch (operator) {
    case 'updateSettings': {
      const {
        actions: _a,
        drivers: _d,
        nlaTracks: _n,
        markers: _m,
        shapeKeys: _s,
        keyingSets: _k,
        ...rest
      } = options.settings ?? {};
      Object.assign(data, rest);
      normalizeAnimation(document);
      return { message: 'Animation settings updated' };
    }
    case 'insertKeyframe': {
      const object =
        document.objects.find((entry) => entry.id === options.objectId) ?? document.objects[0];
      if (!object) throw new Error('No object to keyframe');
      const setId = options.keyingSetId ?? data.activeKeyingSetId;
      const paths =
        BUILTIN_KEYING_SETS[setId] ??
        data.keyingSets.find((set) => set.id === setId)?.paths ??
        (BUILTIN_KEYING_SETS.locRotScale as string[]);
      const target = action();
      let inserted = 0;
      for (const path of paths) {
        if (path === 'pose') continue;
        for (let index = 0; index < 3; index += 1) {
          const dataPath = `objects.${object.id}.${path}`;
          if (
            upsertKey(
              target,
              dataPath,
              index,
              frame,
              objectValue(document, dataPath, index),
              data.autoKeyMode === 'replace' && data.autoKey,
            )
          )
            inserted += 1;
        }
      }
      return {
        message: `Inserted ${inserted} keyframes at frame ${frame}`,
        evaluation: evaluateAnimation(document, frame),
      };
    }
    case 'deleteKeys':
    case 'moveKeys':
    case 'scaleKeys':
    case 'snapKeys':
    case 'cleanKeys':
    case 'sampleKeys':
    case 'decimateKeys':
    case 'duplicateKeys': {
      const target = action();
      let touched = 0;
      for (const curve of target.curves) {
        if (options.curveId && curve.id !== options.curveId) continue;
        if (operator === 'deleteKeys') {
          const before = curve.keyframes.length;
          curve.keyframes = curve.keyframes.filter((key) => key.frame !== frame);
          touched += before - curve.keyframes.length;
        } else if (operator === 'moveKeys') {
          curve.keyframes.forEach((key) => {
            key.frame += finite(options.amount, 1);
            touched += 1;
          });
        } else if (operator === 'scaleKeys') {
          curve.keyframes.forEach((key) => {
            key.frame = frame + (key.frame - frame) * finite(options.amount, 1);
            touched += 1;
          });
        } else if (operator === 'snapKeys') {
          curve.keyframes.forEach((key) => {
            key.frame = Math.round(key.frame);
            touched += 1;
          });
        } else if (operator === 'cleanKeys') {
          const threshold = Math.abs(finite(options.amount, 0.001));
          curve.keyframes = curve.keyframes.filter(
            (key, i, all) =>
              i === 0 ||
              i === all.length - 1 ||
              Math.abs(
                key.value -
                  ((all[i - 1] as BlenderKeyframe).value + (all[i + 1] as BlenderKeyframe).value) /
                    2,
              ) > threshold,
          );
          touched += 1;
        } else if (operator === 'sampleKeys') {
          const step = Math.max(1, Math.round(finite(options.amount, 1)));
          const sampled: BlenderKeyframe[] = [];
          for (let f = data.frameStart; f <= data.frameEnd; f += step) {
            sampled.push({
              frame: f,
              value: evaluateCurve(curve, f),
              type: 'keyframe',
              interpolation: 'linear',
              easing: 'auto',
              easingMode: 'inOut',
              handleLeft: [f - 1, 0],
              handleRight: [f + 1, 0],
              handleType: 'auto',
            });
          }
          curve.keyframes = sampled;
          touched += sampled.length;
        } else if (operator === 'decimateKeys') {
          const ratio = clamp(finite(options.amount, 0.5), 0, 0.99);
          const keep = Math.max(2, Math.round(curve.keyframes.length * (1 - ratio)));
          const stride = curve.keyframes.length / keep;
          curve.keyframes = curve.keyframes.filter(
            (_, i) =>
              i === 0 ||
              i === curve.keyframes.length - 1 ||
              Math.floor(i / stride) !== Math.floor((i - 1) / stride),
          );
          touched += 1;
        } else {
          const copies = curve.keyframes
            .filter((key) => key.frame === frame)
            .map((key) => ({ ...structuredClone(key), frame: frame + finite(options.amount, 10) }));
          curve.keyframes.push(...copies);
          touched += copies.length;
        }
        normalizeCurve(curve);
      }
      return {
        message: `${operator}: ${touched} keys touched`,
        evaluation: evaluateAnimation(document, frame),
      };
    }
    case 'addAction': {
      const created: BlenderAction = {
        id: uid('action'),
        name: options.name || `Action.${data.actions.length + 1}`,
        fakeUser: false,
        stashed: false,
        slot: '',
        curves: [],
      };
      data.actions.push(created);
      data.activeActionId = created.id;
      return { message: `Action ${created.name} created` };
    }
    case 'duplicateAction': {
      const source = action();
      const copy = structuredClone(source);
      copy.id = uid('action');
      copy.name = `${source.name}.001`;
      data.actions.push(copy);
      data.activeActionId = copy.id;
      return { message: `Action duplicated as ${copy.name}` };
    }
    case 'setActiveAction':
      if (!data.actions.some((entry) => entry.id === options.actionId))
        throw new Error('Unknown action');
      data.activeActionId = options.actionId;
      return { message: 'Active action set', evaluation: evaluateAnimation(document, frame) };
    case 'stashAction':
      action().stashed = true;
      action().fakeUser = true;
      return { message: 'Action stashed (fake user)' };
    case 'pushDownAction': {
      const source = action();
      let track = data.nlaTracks.find((entry) => entry.id === options.trackId) ?? data.nlaTracks[0];
      if (!track) {
        track = {
          id: uid('track'),
          name: 'NlaTrack',
          mute: false,
          solo: false,
          lock: false,
          strips: [],
        };
        data.nlaTracks.push(track);
      }
      const frames = source.curves.flatMap((curve) => curve.keyframes.map((key) => key.frame));
      const start = frames.length ? Math.min(...frames) : data.frameStart;
      const end = frames.length ? Math.max(...frames) : data.frameEnd;
      track.strips.push({
        id: uid('strip'),
        name: source.name,
        actionId: source.id,
        start,
        end,
        actionStart: start,
        actionEnd: end,
        blend: 'replace',
        influence: 1,
        extrapolation: 'hold',
        repeat: 1,
        scale: 1,
        reverse: false,
        mute: false,
        meta: false,
      });
      return { message: `Pushed ${source.name} down to NLA track ${track.name}` };
    }
    case 'addCurve': {
      const target = action();
      const curve: BlenderFCurve = {
        id: uid('curve'),
        dataPath: options.dataPath || 'objects.cube.transform.position',
        arrayIndex: options.arrayIndex ?? 0,
        group: '',
        mute: false,
        extrapolation: 'constant',
        keyframes: [],
        modifiers: [],
      };
      target.curves.push(curve);
      upsertKey(target, curve.dataPath, curve.arrayIndex, frame, finite(options.value, 0), false);
      return { message: `Curve ${curve.dataPath}[${curve.arrayIndex}] added` };
    }
    case 'deleteCurve': {
      const target = action();
      target.curves = target.curves.filter((curve) => curve.id !== options.curveId);
      return { message: 'Curve deleted' };
    }
    case 'addModifier': {
      const curve =
        action().curves.find((entry) => entry.id === options.curveId) ?? action().curves[0];
      if (!curve) throw new Error('No curve for modifier');
      const type = (options.modifierType ?? 'noise') as BlenderFCurve['modifiers'][number]['type'];
      const params =
        type === 'noise'
          ? [0.1, 0.1, 0, 1]
          : type === 'generator'
            ? [0, 0.01]
            : type === 'limits'
              ? [0, 0, -1, 1]
              : type === 'stepped'
                ? [2, 0]
                : [1, 0];
      curve.modifiers.push({
        id: uid('modifier'),
        type,
        mute: false,
        params,
        mode: type === 'builtIn' ? 'sine' : '',
      });
      return { message: `${type} modifier added`, evaluation: evaluateAnimation(document, frame) };
    }
    case 'addDriver': {
      const driver: BlenderDriver = {
        id: uid('driver'),
        dataPath: options.dataPath || options.driver?.dataPath || 'objects.cube.transform.position',
        arrayIndex: options.arrayIndex ?? options.driver?.arrayIndex ?? 1,
        type: options.driver?.type ?? 'scripted',
        expression: options.driver?.expression ?? 'frame / 24',
        variables: options.driver?.variables ?? [],
        mute: false,
      };
      data.drivers.push(driver);
      return { message: 'Driver added', evaluation: evaluateAnimation(document, frame) };
    }
    case 'deleteDriver':
      data.drivers = data.drivers.filter((driver) => driver.id !== options.driverId);
      return { message: 'Driver deleted' };
    case 'addNlaTrack': {
      const track = {
        id: uid('track'),
        name: options.name || `NlaTrack.${data.nlaTracks.length + 1}`,
        mute: false,
        solo: false,
        lock: false,
        strips: [],
      };
      data.nlaTracks.push(track);
      return { message: `NLA track ${track.name} added` };
    }
    case 'addNlaStrip': {
      const track =
        data.nlaTracks.find((entry) => entry.id === options.trackId) ?? data.nlaTracks[0];
      if (!track) throw new Error('No NLA track');
      const source = action();
      track.strips.push({
        id: uid('strip'),
        name: options.name || source.name,
        actionId: source.id,
        start: frame,
        end: frame + 24,
        actionStart: data.frameStart,
        actionEnd: data.frameEnd,
        blend: 'replace',
        influence: 1,
        extrapolation: 'hold',
        repeat: 1,
        scale: 1,
        reverse: false,
        mute: false,
        meta: false,
        ...(options.strip as object),
      } as never);
      normalizeAnimation(document);
      return { message: 'NLA strip added', evaluation: evaluateAnimation(document, frame) };
    }
    case 'updateNlaTrack': {
      const track = data.nlaTracks.find((entry) => entry.id === options.trackId);
      if (!track) throw new Error('Unknown NLA track');
      if (options.name === 'mute') track.mute = !track.mute;
      else if (options.name === 'solo') track.solo = !track.solo;
      else if (options.name === 'lock') track.lock = !track.lock;
      return {
        message: `Track ${track.name} updated`,
        evaluation: evaluateAnimation(document, frame),
      };
    }
    case 'addMarker': {
      data.markers.push({
        id: uid('marker'),
        name: options.name || `Marker ${data.markers.length + 1}`,
        frame: Math.round(frame),
        ...(options.objectId ? { cameraObjectId: options.objectId } : {}),
      });
      normalizeAnimation(document);
      return { message: 'Marker added' };
    }
    case 'deleteMarker':
      data.markers = data.markers.filter((marker) => marker.id !== options.markerId);
      return { message: 'Marker deleted' };
    case 'addShapeKey': {
      const object =
        document.objects.find((entry) => entry.id === options.objectId) ?? document.objects[0];
      if (!object) throw new Error('No object for shape key');
      const basis = !data.shapeKeys.some((key) => key.objectId === object.id);
      data.shapeKeys.push({
        id: uid('shape'),
        name: options.name || (basis ? 'Basis' : `Key ${data.shapeKeys.length}`),
        objectId: object.id,
        value: 0,
        mute: false,
        pin: false,
        relative: true,
        offsets: [],
      });
      return { message: 'Shape key added' };
    }
    case 'updateShapeKey': {
      const key = data.shapeKeys.find((entry) => entry.id === options.shapeKeyId);
      if (!key) throw new Error('Unknown shape key');
      if (options.shapeKey?.value !== undefined) key.value = clamp(options.shapeKey.value, 0, 1);
      if (options.shapeKey?.mute !== undefined) key.mute = options.shapeKey.mute;
      if (options.shapeKey?.pin !== undefined) key.pin = options.shapeKey.pin;
      return { message: `Shape key ${key.name} = ${key.value}` };
    }
    case 'mirrorShapeKey': {
      const key = data.shapeKeys.find((entry) => entry.id === options.shapeKeyId);
      if (!key) throw new Error('Unknown shape key');
      const mirrored = structuredClone(key);
      mirrored.id = uid('shape');
      mirrored.name = key.name.endsWith('.L')
        ? `${key.name.slice(0, -2)}.R`
        : key.name.endsWith('.R')
          ? `${key.name.slice(0, -2)}.L`
          : `${key.name}.mirror`;
      mirrored.offsets = key.offsets.map(([x, y, z]) => [-x, y, z] as [number, number, number]);
      data.shapeKeys.push(mirrored);
      return { message: `Shape key mirrored as ${mirrored.name}` };
    }
    case 'bakeAction': {
      const step = Math.max(1, Math.round(finite(options.amount, 1)));
      const baked: BlenderAction = {
        id: uid('action'),
        name: options.name || 'BakedAction',
        fakeUser: true,
        stashed: false,
        slot: '',
        curves: [],
      };
      const paths = new Set<string>();
      for (const entry of data.actions)
        for (const curve of entry.curves) paths.add(`${curve.dataPath}|${curve.arrayIndex}`);
      for (const driver of data.drivers) paths.add(`${driver.dataPath}|${driver.arrayIndex}`);
      for (const path of paths) {
        const [dataPath, index] = path.split('|');
        for (let f = data.frameStart; f <= data.frameEnd; f += step) {
          const evaluation = evaluateAnimation(document, f);
          upsertKey(
            baked,
            dataPath as string,
            Number(index),
            f,
            evaluation.values[`${dataPath}[${index}]`] ?? 0,
            false,
          );
        }
      }
      data.actions.push(baked);
      return { message: `Baked ${baked.curves.length} curves every ${step} frame(s)` };
    }
    case 'addKeyingSet': {
      const set = {
        id: uid('keying'),
        name: options.name || 'Keying Set',
        paths: options.dataPath ? [options.dataPath] : ['transform.position'],
      };
      data.keyingSets.push(set);
      data.activeKeyingSetId = set.id;
      return { message: `Keying set ${set.name} added` };
    }
  }
}

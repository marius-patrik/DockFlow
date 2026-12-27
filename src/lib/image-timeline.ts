/** Slice 10 pure logic: frame animation + video timeline + variables /
 * data-driven graphics. No pixel work here — the server renders frames
 * (image-timeline.ts) from these structures; this module owns the maths:
 * tweening, keyframe evaluation, clip trim/split/lift/extract, onion-skin
 * planning, GIF disposal planning and data-set CSV parsing/validation. */

export interface FrameLayerState {
  visible: boolean;
  opacity: number;
  /** Pixel offset applied to the layer when this frame renders (tween). */
  offsetX?: number;
  offsetY?: number;
}

export interface AnimationFrame {
  id: string;
  name: string;
  delayMs: number;
  layerState: Record<string, FrameLayerState>;
}

export type KeyframeProperty =
  'opacity' | 'positionX' | 'positionY' | 'styleOpacity' | 'maskX' | 'maskY' | 'filterAmount';

export interface TimelineKeyframe {
  id: string;
  property: KeyframeProperty;
  /** Seconds from the clip start. */
  timeSec: number;
  value: number;
  interpolation: 'hold' | 'linear';
}

export interface VideoClip {
  id: string;
  layerId: string;
  name: string;
  /** Position on the timeline, seconds. */
  startSec: number;
  /** Visible duration on the timeline, seconds. */
  durationSec: number;
  /** Source in/out points, seconds into the source footage. */
  inSec: number;
  outSec: number;
  sourceFps: number;
  /** Interpret-footage frame rate; playback speed = interpret/source. */
  interpretFps: number;
  alphaMode: 'straight' | 'premultiplied' | 'ignore';
  keyframes: TimelineKeyframe[];
}

export interface TimelineAudio {
  name: string;
  volume: number;
  fadeInSec: number;
  fadeOutSec: number;
  muted: boolean;
  /** Base64 audio (mp3/wav/m4a), capped server-side. Absent = silent track. */
  dataBase64?: string;
}

export interface ImageTimeline {
  kind: 'frames' | 'video';
  fps: number;
  /** 0 = loop forever (GIF semantics). */
  loopCount: number;
  workArea: { startFrame: number; endFrame: number } | null;
  onionSkin: { enabled: boolean; before: number; after: number; opacity: number };
  frames: AnimationFrame[];
  clips: VideoClip[];
  audio: TimelineAudio | null;
}

export const DEFAULT_TIMELINE: ImageTimeline = {
  kind: 'frames',
  fps: 12,
  loopCount: 0,
  workArea: null,
  onionSkin: { enabled: false, before: 1, after: 1, opacity: 0.35 },
  frames: [],
  clips: [],
  audio: null,
};

const clamp = (v: number, lo: number, hi: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

export function clampTimeline(t: ImageTimeline): ImageTimeline {
  return {
    ...t,
    fps: clamp(t.fps, 1, 120),
    loopCount: Math.max(0, Math.min(65535, Math.round(t.loopCount) || 0)),
    onionSkin: {
      enabled: !!t.onionSkin.enabled,
      before: Math.round(clamp(t.onionSkin.before, 0, 10)),
      after: Math.round(clamp(t.onionSkin.after, 0, 10)),
      opacity: clamp(t.onionSkin.opacity, 0.05, 1),
    },
    frames: t.frames.slice(0, 1000).map((f) => ({
      ...f,
      delayMs: clamp(f.delayMs, 0, 60000),
      layerState: Object.fromEntries(
        Object.entries(f.layerState).map(([id, s]) => [
          id,
          {
            visible: !!s.visible,
            opacity: clamp(s.opacity, 0, 1),
            ...(s.offsetX ? { offsetX: clamp(s.offsetX, -16384, 16384) } : {}),
            ...(s.offsetY ? { offsetY: clamp(s.offsetY, -16384, 16384) } : {}),
          },
        ]),
      ),
    })),
    clips: t.clips.slice(0, 500).map((c) => ({
      ...c,
      startSec: clamp(c.startSec, 0, 86400),
      durationSec: clamp(c.durationSec, 0.01, 86400),
      inSec: clamp(c.inSec, 0, 86400),
      outSec: clamp(Math.max(c.outSec, c.inSec + 0.01), 0, 86400),
      sourceFps: clamp(c.sourceFps, 1, 240),
      interpretFps: clamp(c.interpretFps, 1, 240),
      keyframes: c.keyframes
        .slice(0, 1000)
        .map((k) => ({ ...k, timeSec: clamp(k.timeSec, 0, 86400) }))
        .sort((a, b) => a.timeSec - b.timeSec),
    })),
    audio: t.audio
      ? {
          ...t.audio,
          volume: clamp(t.audio.volume, 0, 2),
          fadeInSec: clamp(t.audio.fadeInSec, 0, 60),
          fadeOutSec: clamp(t.audio.fadeOutSec, 0, 60),
        }
      : null,
  };
}

/** Total frame-animation duration in ms (work area honoured when set). */
export function timelineDurationMs(t: ImageTimeline): number {
  const frames = workAreaFrames(t);
  return frames.reduce((sum, f) => sum + f.delayMs, 0);
}

export function workAreaFrames(t: ImageTimeline): AnimationFrame[] {
  if (!t.workArea) return t.frames;
  const start = clamp(Math.round(t.workArea.startFrame), 0, Math.max(0, t.frames.length - 1));
  const end = clamp(Math.round(t.workArea.endFrame), start, Math.max(0, t.frames.length - 1));
  return t.frames.slice(start, end + 1);
}

/** Video timeline duration: latest clip end (or frame duration). */
export function timelineDurationSec(t: ImageTimeline): number {
  if (t.kind === 'video' && t.clips.length)
    return Math.max(...t.clips.map((c) => c.startSec + c.durationSec));
  return timelineDurationMs(t) / 1000;
}

/** Frame index at a playhead time (ms), looping per loopCount for preview. */
export function frameAtTime(t: ImageTimeline, timeMs: number): number {
  const frames = workAreaFrames(t);
  if (!frames.length) return -1;
  const total = frames.reduce((s, f) => s + Math.max(1, f.delayMs), 0);
  let at = Math.max(0, timeMs);
  if (t.loopCount === 0 || at < total * t.loopCount) at %= total;
  else at = total - 1;
  let acc = 0;
  for (let i = 0; i < frames.length; i++) {
    acc += Math.max(1, frames[i]!.delayMs);
    if (at < acc) return i;
  }
  return frames.length - 1;
}

/** Onion-skin plan: neighbouring frame indices with fading opacity. */
export function onionSkinPlan(
  t: ImageTimeline,
  frameIndex: number,
): { index: number; opacity: number }[] {
  if (!t.onionSkin.enabled) return [];
  const out: { index: number; opacity: number }[] = [];
  for (let d = t.onionSkin.before; d >= 1; d--) {
    const index = frameIndex - d;
    if (index >= 0)
      out.push({ index, opacity: t.onionSkin.opacity * (1 - (d - 1) / (t.onionSkin.before + 1)) });
  }
  for (let d = 1; d <= t.onionSkin.after; d++) {
    const index = frameIndex + d;
    if (index < t.frames.length)
      out.push({ index, opacity: t.onionSkin.opacity * (1 - (d - 1) / (t.onionSkin.after + 1)) });
  }
  return out;
}

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

/** Tween: generate `steps` intermediate frames between two frames,
 * interpolating layer opacity and position offsets (visibility flips at
 * the midpoint for layers present in only one end when effects is on). */
export function tweenFrames(
  a: AnimationFrame,
  b: AnimationFrame,
  steps: number,
  options: { position: boolean; opacity: boolean; effects: boolean },
  makeId: () => string,
): AnimationFrame[] {
  const n = Math.round(clamp(steps, 1, 200));
  const ids = new Set([...Object.keys(a.layerState), ...Object.keys(b.layerState)]);
  const out: AnimationFrame[] = [];
  for (let s = 1; s <= n; s++) {
    const f = s / (n + 1);
    const layerState: Record<string, FrameLayerState> = {};
    for (const id of ids) {
      const sa = a.layerState[id];
      const sb = b.layerState[id];
      const visible = options.effects
        ? f < 0.5
          ? (sa?.visible ?? false)
          : (sb?.visible ?? false)
        : (sa?.visible ?? sb?.visible ?? false);
      layerState[id] = {
        visible,
        opacity: options.opacity
          ? lerp(sa?.opacity ?? 0, sb?.opacity ?? 0, f)
          : (sa?.opacity ?? sb?.opacity ?? 1),
        ...(options.position
          ? {
              offsetX: lerp(sa?.offsetX ?? 0, sb?.offsetX ?? 0, f),
              offsetY: lerp(sa?.offsetY ?? 0, sb?.offsetY ?? 0, f),
            }
          : {}),
      };
    }
    out.push({
      id: makeId(),
      name: `Tween ${s}`,
      delayMs: Math.round(lerp(a.delayMs, b.delayMs, f)),
      layerState,
    });
  }
  return out;
}

/** Optimise animation: merge consecutive frames with identical layer
 * state (delays summed) — the frame-count half of PS optimise; pixel
 * differencing happens at GIF encode via disposal planning below. */
export function optimizeFrames(frames: AnimationFrame[]): AnimationFrame[] {
  const out: AnimationFrame[] = [];
  for (const frame of frames) {
    const prev = out[out.length - 1];
    if (prev && JSON.stringify(prev.layerState) === JSON.stringify(frame.layerState))
      prev.delayMs += frame.delayMs;
    else out.push(structuredClone(frame));
  }
  return out;
}

/** GIF frame disposal plan: 'background' when the next frame needs a
 * clean canvas (any layer hides), else 'none' (keep compositing). */
export function gifDisposalPlan(frames: AnimationFrame[]): ('none' | 'background')[] {
  return frames.map((frame, i) => {
    const next = frames[i + 1];
    if (!next) return 'none';
    for (const [id, state] of Object.entries(frame.layerState))
      if (state.visible && !(next.layerState[id]?.visible ?? false)) return 'background';
    return 'none';
  });
}

/** Keyframe value at clip-local time; hold = step, linear = interpolate.
 * Before the first / after the last keyframe the end values hold. */
export function keyframeValueAt(
  clip: VideoClip,
  property: KeyframeProperty,
  timeSec: number,
  fallback: number,
): number {
  const keys = clip.keyframes
    .filter((k) => k.property === property)
    .sort((a, b) => a.timeSec - b.timeSec);
  if (!keys.length) return fallback;
  if (timeSec <= keys[0]!.timeSec) return keys[0]!.value;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]!;
    const b = keys[i + 1]!;
    if (timeSec < b.timeSec) {
      if (a.interpolation === 'hold' || b.timeSec === a.timeSec) return a.value;
      return lerp(a.value, b.value, (timeSec - a.timeSec) / (b.timeSec - a.timeSec));
    }
  }
  return keys[keys.length - 1]!.value;
}

/** Next/previous keyframe time across all properties (navigation). */
export function adjacentKeyframeTime(
  clip: VideoClip,
  timeSec: number,
  direction: 1 | -1,
): number | null {
  const times = [...new Set(clip.keyframes.map((k) => k.timeSec))].sort((a, b) => a - b);
  if (direction === 1) return times.find((t) => t > timeSec + 1e-9) ?? null;
  const before = times.filter((t) => t < timeSec - 1e-9);
  return before.length ? before[before.length - 1]! : null;
}

/** Split a clip at timeline time; null when outside the clip. Keyframes
 * partition and re-base; source in-point advances by the split offset
 * scaled by interpret-footage speed. */
export function splitClip(
  clip: VideoClip,
  atSec: number,
  makeId: () => string,
): [VideoClip, VideoClip] | null {
  const local = atSec - clip.startSec;
  if (local <= 0.001 || local >= clip.durationSec - 0.001) return null;
  const speed = clip.interpretFps / clip.sourceFps;
  const left: VideoClip = {
    ...structuredClone(clip),
    durationSec: local,
    outSec: clip.inSec + local * speed,
    keyframes: clip.keyframes.filter((k) => k.timeSec <= local).map((k) => ({ ...k })),
  };
  const right: VideoClip = {
    ...structuredClone(clip),
    id: makeId(),
    name: `${clip.name} (2)`,
    startSec: atSec,
    durationSec: clip.durationSec - local,
    inSec: clip.inSec + local * speed,
    keyframes: clip.keyframes
      .filter((k) => k.timeSec > local)
      .map((k) => ({ ...k, id: makeId(), timeSec: k.timeSec - local })),
  };
  return [left, right];
}

/** Trim clip head/tail by delta seconds (positive head = shorten from
 * the left, moving start + in-point; positive tail = lengthen right,
 * bounded by source out-point). */
export function trimClip(clip: VideoClip, edge: 'head' | 'tail', deltaSec: number): VideoClip {
  const speed = clip.interpretFps / clip.sourceFps;
  const next = structuredClone(clip);
  if (edge === 'head') {
    const d = clamp(deltaSec, -clip.inSec / speed, clip.durationSec - 0.01);
    next.startSec += d;
    next.durationSec -= d;
    next.inSec += d * speed;
    next.keyframes = next.keyframes
      .map((k) => ({ ...k, timeSec: k.timeSec - d }))
      .filter((k) => k.timeSec >= 0);
  } else {
    const maxGrow = (clip.outSec - clip.inSec) / speed - clip.durationSec;
    next.durationSec = clamp(clip.durationSec + deltaSec, 0.01, clip.durationSec + maxGrow);
  }
  return next;
}

/** Lift removes a clip leaving a gap; extract removes it and shifts
 * later clips left to close the gap (ripple delete). */
export function removeClip(
  clips: VideoClip[],
  clipId: string,
  mode: 'lift' | 'extract',
): VideoClip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return clips;
  const rest = clips.filter((c) => c.id !== clipId).map((c) => structuredClone(c));
  if (mode === 'extract')
    for (const clip of rest)
      if (clip.startSec >= target.startSec + target.durationSec - 1e-9)
        clip.startSec -= target.durationSec;
  return rest.sort((a, b) => a.startSec - b.startSec);
}

// ---- Variables / data-driven graphics (§21) ----

export type VariableKind = 'visibility' | 'text' | 'pixel';

export interface ImageVariable {
  id: string;
  name: string;
  kind: VariableKind;
  layerId: string;
}

export interface DataSet {
  id: string;
  name: string;
  values: Record<string, string>;
}

/** Parse data-set CSV: header row names variables, each following row is
 * one data set (first column may be a set name when header[0] is "name"
 * or "dataset"). Quoted cells with commas/newlines supported. */
export function parseDataSetCsv(csv: string): { variables: string[]; rows: DataSet[] } {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i]!;
    if (quoted) {
      if (ch === '"' && csv[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && csv[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  if (!rows.length) return { variables: [], rows: [] };
  const header = rows[0]!.map((h) => h.trim());
  const hasName = /^(name|dataset|data set)$/i.test(header[0] ?? '');
  const variables = hasName ? header.slice(1) : header;
  const sets = rows.slice(1).map((cells, i) => {
    const values: Record<string, string> = {};
    variables.forEach((name, j) => {
      values[name] = (cells[hasName ? j + 1 : j] ?? '').trim();
    });
    return {
      id: `dataset-${i + 1}`,
      name: hasName && cells[0]?.trim() ? cells[0].trim() : `Data set ${i + 1}`,
      values,
    };
  });
  return { variables, rows: sets };
}

/** Validate data sets against defined variables: unknown columns,
 * missing values and visibility values that are not boolean-ish. */
export function validateDataSets(
  variables: ImageVariable[],
  sets: DataSet[],
): { set: string; issue: string }[] {
  const issues: { set: string; issue: string }[] = [];
  const byName = new Map(variables.map((v) => [v.name, v]));
  for (const set of sets) {
    for (const [name, value] of Object.entries(set.values)) {
      const variable = byName.get(name);
      if (!variable) issues.push({ set: set.name, issue: `unknown variable "${name}"` });
      else if (
        variable.kind === 'visibility' &&
        !/^(true|false|yes|no|1|0|show|hide)$/i.test(value)
      )
        issues.push({
          set: set.name,
          issue: `"${name}" visibility value "${value}" is not boolean`,
        });
      else if (value === '') issues.push({ set: set.name, issue: `"${name}" is empty` });
    }
    for (const variable of variables)
      if (!(variable.name in set.values))
        issues.push({ set: set.name, issue: `missing value for "${variable.name}"` });
  }
  return issues;
}

export const parseVisibilityValue = (value: string): boolean =>
  /^(true|yes|1|show)$/i.test(value.trim());

/** Cinemagraph plan: frames where only masked layers animate — reports
 * which layers change across frames vs stay frozen (comps interplay). */
export function cinemagraphPlan(t: ImageTimeline): { animated: string[]; frozen: string[] } {
  const ids = new Set<string>();
  for (const frame of t.frames) for (const id of Object.keys(frame.layerState)) ids.add(id);
  const animated: string[] = [];
  const frozen: string[] = [];
  for (const id of ids) {
    const states = new Set(
      t.frames.map((f) => JSON.stringify(f.layerState[id] ?? { visible: false, opacity: 0 })),
    );
    (states.size > 1 ? animated : frozen).push(id);
  }
  return { animated, frozen };
}

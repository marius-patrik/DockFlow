/**
 * Motion study (Fusion parity §8: joint positions keyframed over
 * time; animate model — play, loop, speed control). Pure engine
 * shared by the panel, the cad.bodies.motionStudy* procedures
 * (auto-MCP) and tests: a study is one keyframe track per joint,
 * sampled with the storyboard easing set, validated against the
 * design's joints and their limits, and applied back onto the
 * design so `evaluateAssembly` poses the model. Playback is a pure
 * clock resolution (elapsed × speed, once/loop/ping-pong) so the
 * viewport, an agent and a frame exporter all agree on the pose at
 * a given wall-clock moment. Fail-closed: unknown/rigid/suppressed
 * joints, duplicate tracks or keyframe times, non-finite values
 * and keyframes outside joint limits refuse by name; nothing is
 * silently clamped. Viewport playback controls remain panel work.
 */

import { easingValue } from './animation';
import type { CadDesign, CadJoint } from './cad-types';
import type { CadAnimationEasing } from './render-types';

export type MotionLoopMode = 'once' | 'loop' | 'ping-pong';

export const MOTION_LOOP_MODES: MotionLoopMode[] = ['once', 'loop', 'ping-pong'];
export const MOTION_EASINGS: CadAnimationEasing[] = [
  'linear',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'smooth',
];

/** Motion channels each joint type actually drives (see CadJoint). */
const JOINT_CHANNELS: Record<CadJoint['type'], number> = {
  rigid: 0,
  revolute: 1,
  slider: 1,
  cylindrical: 2,
  'pin-slot': 2,
  planar: 3,
  ball: 3,
};

export interface MotionKeyframe {
  timeSec: number;
  /** Joint channel values (degrees / mm per joint type). */
  values: [number, number, number];
  /** Easing of the segment starting at this keyframe. */
  easing?: CadAnimationEasing | undefined;
}

export interface MotionTrack {
  jointId: string;
  keyframes: MotionKeyframe[];
}

export interface MotionStudy {
  id?: string | undefined;
  name?: string | undefined;
  /** Defaults to the last keyframe time across all tracks. */
  durationSec?: number | undefined;
  tracks: MotionTrack[];
}

export interface MotionStudyValidation {
  ok: boolean;
  durationSec: number;
  refusals: string[];
  warnings: string[];
}

const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const round6 = (value: number): number => Math.round(value * 1e6) / 1e6;

export function motionStudyCatalogue() {
  return {
    loopModes: MOTION_LOOP_MODES,
    easings: MOTION_EASINGS,
    jointChannels: JOINT_CHANNELS,
    holdOutsideKeyframes: true,
  };
}

interface ValidationSink {
  refusals: string[];
  warnings: string[];
}

function validateKeyframeValues(
  joint: CadJoint,
  keyframe: MotionKeyframe,
  sink: ValidationSink,
): void {
  const channels = JOINT_CHANNELS[joint.type];
  const values = Array.isArray(keyframe.values) ? keyframe.values : [];
  for (let channel = 0; channel < 3; channel++) {
    const value = values[channel];
    const where = `joint ${joint.name} keyframe at ${keyframe.timeSec}s channel ${channel}`;
    if (!finite(value)) {
      sink.refusals.push(`${where} must be a finite number`);
      continue;
    }
    if (channel >= channels && value !== 0) {
      sink.warnings.push(
        `joint ${joint.name} (${joint.type}) ignores channel ${channel}; keyframed value ${value} has no effect`,
      );
    }
    const limit = joint.limits?.[channel];
    if (limit?.min !== undefined && value < limit.min) {
      sink.refusals.push(`${where} value ${value} is below its limit ${limit.min}`);
    }
    if (limit?.max !== undefined && value > limit.max) {
      sink.refusals.push(`${where} value ${value} is above its limit ${limit.max}`);
    }
  }
}

/** Validate one track; returns its last keyframe time (0 when none). */
function validateTrack(
  design: CadDesign,
  joint: CadJoint,
  track: MotionTrack,
  sink: ValidationSink,
): number {
  if (joint.type === 'rigid') {
    sink.refusals.push(`joint ${joint.name} is rigid and has no motion to keyframe`);
  }
  if (joint.suppressed) {
    sink.refusals.push(`joint ${joint.name} is suppressed and cannot be keyframed`);
  }
  const keyframes = Array.isArray(track.keyframes) ? track.keyframes : [];
  if (keyframes.length === 0) {
    sink.refusals.push(`motion track for joint ${joint.name} needs at least one keyframe`);
    return 0;
  }
  if (keyframes.length === 1) {
    sink.warnings.push(`motion track for joint ${joint.name} holds one keyframe (constant pose)`);
  }
  let lastKeyframeSec = 0;
  const seenTimes = new Set<number>();
  for (const keyframe of keyframes) {
    if (!finite(keyframe.timeSec) || keyframe.timeSec < 0) {
      sink.refusals.push(`joint ${joint.name} keyframe time must be a finite number >= 0`);
      continue;
    }
    if (seenTimes.has(keyframe.timeSec)) {
      sink.refusals.push(`joint ${joint.name} has two keyframes at ${keyframe.timeSec}s`);
    }
    seenTimes.add(keyframe.timeSec);
    lastKeyframeSec = Math.max(lastKeyframeSec, keyframe.timeSec);
    if (keyframe.easing !== undefined && !MOTION_EASINGS.includes(keyframe.easing)) {
      sink.refusals.push(
        `unknown easing on joint ${joint.name} keyframe: ${String(keyframe.easing)}`,
      );
    }
    validateKeyframeValues(joint, keyframe, sink);
  }
  if ((design.motionLinks ?? []).some((link) => link.drivenJointId === track.jointId)) {
    sink.warnings.push(
      `joint ${joint.name} is driven by a motion link; assembly evaluation overwrites its channel 0`,
    );
  }
  return lastKeyframeSec;
}

export function validateMotionStudy(design: CadDesign, study: MotionStudy): MotionStudyValidation {
  const sink: ValidationSink = { refusals: [], warnings: [] };
  const joints = new Map((design.joints ?? []).map((joint) => [joint.id, joint]));
  const tracks = Array.isArray(study?.tracks) ? study.tracks : [];
  if (tracks.length === 0) sink.refusals.push('motion study needs at least one joint track');

  const seenJoints = new Set<string>();
  let lastKeyframeSec = 0;
  for (const track of tracks) {
    const joint = joints.get(track.jointId);
    if (!joint) {
      sink.refusals.push(`unknown joint in motion track: ${String(track.jointId)}`);
      continue;
    }
    if (seenJoints.has(track.jointId)) {
      sink.refusals.push(`duplicate motion track for joint ${joint.name}`);
    }
    seenJoints.add(track.jointId);
    lastKeyframeSec = Math.max(lastKeyframeSec, validateTrack(design, joint, track, sink));
  }

  let durationSec = lastKeyframeSec;
  if (study?.durationSec !== undefined) {
    if (!finite(study.durationSec) || study.durationSec <= 0) {
      sink.refusals.push('motion study duration must be a positive number of seconds');
    } else if (study.durationSec < lastKeyframeSec) {
      sink.refusals.push(
        `motion study duration ${study.durationSec}s ends before its last keyframe at ${lastKeyframeSec}s`,
      );
    } else {
      durationSec = study.durationSec;
    }
  } else if (tracks.length > 0 && lastKeyframeSec <= 0 && sink.refusals.length === 0) {
    sink.refusals.push(
      'motion study duration is zero: keyframe a joint past 0s or set durationSec',
    );
  }

  return { ok: sink.refusals.length === 0, durationSec, ...sink };
}

function sampleTrack(track: MotionTrack, timeSec: number): [number, number, number] {
  const keyframes = [...track.keyframes].sort((a, b) => a.timeSec - b.timeSec);
  const first = keyframes[0] as MotionKeyframe;
  const last = keyframes[keyframes.length - 1] as MotionKeyframe;
  if (timeSec <= first.timeSec) return [...first.values] as [number, number, number];
  if (timeSec >= last.timeSec) return [...last.values] as [number, number, number];
  for (let index = 0; index < keyframes.length - 1; index++) {
    const from = keyframes[index] as MotionKeyframe;
    const to = keyframes[index + 1] as MotionKeyframe;
    if (timeSec < from.timeSec || timeSec > to.timeSec) continue;
    const span = to.timeSec - from.timeSec;
    const progress = easingValue(
      from.easing ?? 'linear',
      span > 0 ? (timeSec - from.timeSec) / span : 1,
    );
    return [0, 1, 2].map((channel) =>
      round6(
        (from.values[channel] as number) +
          ((to.values[channel] as number) - (from.values[channel] as number)) * progress,
      ),
    ) as [number, number, number];
  }
  return [...last.values] as [number, number, number];
}

export interface MotionStudySample extends MotionStudyValidation {
  /** Study time actually sampled (clamped into the study). */
  timeSec: number;
  values: Record<string, [number, number, number]>;
}

/** Joint values at a study time; holds the end keyframes outside a track. */
export function sampleMotionStudy(
  design: CadDesign,
  study: MotionStudy,
  timeSec: number,
): MotionStudySample {
  const validation = validateMotionStudy(design, study);
  const refusals = [...validation.refusals];
  const warnings = [...validation.warnings];
  if (!finite(timeSec)) refusals.push('sample time must be a finite number of seconds');
  const clamped = finite(timeSec) ? Math.min(validation.durationSec, Math.max(0, timeSec)) : 0;
  if (finite(timeSec) && clamped !== timeSec) {
    warnings.push(`sample time ${timeSec}s clamped to ${clamped}s (study duration)`);
  }
  const values: Record<string, [number, number, number]> = {};
  if (refusals.length === 0) {
    for (const track of study.tracks) values[track.jointId] = sampleTrack(track, clamped);
  }
  return {
    ok: refusals.length === 0,
    durationSec: validation.durationSec,
    timeSec: clamped,
    values,
    refusals,
    warnings,
  };
}

export interface MotionPlaybackInput {
  durationSec: number;
  /** Wall-clock seconds since play was pressed. */
  elapsedSec: number;
  /** Playback speed multiplier; defaults to 1, must be positive. */
  speed?: number | undefined;
  loop?: MotionLoopMode | undefined;
}

export interface MotionPlayback {
  ok: boolean;
  /** Study time to sample. */
  timeSec: number;
  /** Completed cycles (loop / ping-pong round trips). */
  cycle: number;
  direction: 1 | -1;
  finished: boolean;
  refusals: string[];
}

/** Resolve play/loop/speed into the study time at a wall-clock moment. */
export function resolveMotionPlayback(input: MotionPlaybackInput): MotionPlayback {
  const refusals: string[] = [];
  const loop = input.loop ?? 'once';
  const speed = input.speed ?? 1;
  if (!MOTION_LOOP_MODES.includes(loop)) refusals.push(`unknown loop mode: ${String(input.loop)}`);
  if (!finite(input.durationSec) || input.durationSec <= 0) {
    refusals.push('playback duration must be a positive number of seconds');
  }
  if (!finite(input.elapsedSec) || input.elapsedSec < 0) {
    refusals.push('elapsed time must be a finite number of seconds >= 0');
  }
  if (!finite(speed) || speed <= 0) refusals.push('playback speed must be a positive number');
  if (refusals.length > 0) {
    return { ok: false, timeSec: 0, cycle: 0, direction: 1, finished: false, refusals };
  }
  const duration = input.durationSec;
  const played = input.elapsedSec * speed;
  if (loop === 'once') {
    return {
      ok: true,
      timeSec: round6(Math.min(duration, played)),
      cycle: 0,
      direction: 1,
      finished: played >= duration,
      refusals,
    };
  }
  if (loop === 'loop') {
    const cycle = Math.floor(played / duration);
    return {
      ok: true,
      timeSec: round6(played - cycle * duration),
      cycle,
      direction: 1,
      finished: false,
      refusals,
    };
  }
  const period = duration * 2;
  const cycle = Math.floor(played / period);
  const phase = played - cycle * period;
  const forward = phase <= duration;
  return {
    ok: true,
    timeSec: round6(forward ? phase : period - phase),
    cycle,
    direction: forward ? 1 : -1,
    finished: false,
    refusals,
  };
}

/** Study-time frame stamps at an fps, inclusive of the end frame. */
export function motionFrameTimes(durationSec: number, fps: number): number[] {
  if (!finite(durationSec) || durationSec <= 0 || !finite(fps) || fps <= 0) return [];
  const frames = Math.max(2, Math.round(durationSec * fps) + 1);
  return Array.from({ length: frames }, (_, index) => round6(Math.min(durationSec, index / fps)));
}

export interface AppliedMotionStudy extends MotionStudySample {
  /** Design with sampled joint values; null when refused. */
  document: CadDesign | null;
}

/** Pose the design at a study time (input design is not mutated). */
export function applyMotionStudy(
  design: CadDesign,
  study: MotionStudy,
  timeSec: number,
): AppliedMotionStudy {
  const sample = sampleMotionStudy(design, study, timeSec);
  if (!sample.ok) return { ...sample, document: null };
  const document: CadDesign = {
    ...design,
    joints: (design.joints ?? []).map((joint) => {
      const values = sample.values[joint.id];
      return values ? { ...joint, values: [...values] as [number, number, number] } : joint;
    }),
  };
  return { ...sample, document };
}

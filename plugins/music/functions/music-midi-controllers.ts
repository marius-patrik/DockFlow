/**
 * MIDI mid-note controller automation (music parity, PLAN row 69):
 * turn the control-change events a parsed Standard MIDI File
 * already carries into the per-channel controller curve a synth or
 * editor UI consumes — volume, expression, pan and the other
 * continuous controllers as they move *during* a sounding note,
 * not only the values in force at note start.
 *
 * Pure and dependency-free, in its own module so it composes with
 * `music-midi.ts` (parser/timeline/schedule) and the pitch-bend
 * module without any side owning another's state. Controllers are
 * step-held, as MIDI sends them: the last value at or before a
 * tick is the value at that tick — no invented interpolation or
 * smoothing; a synth that wants a ramp ramps between points.
 *
 * Scope, deliberately disjoint from the neighbouring slices:
 * pedals (CC64/66/67/69) and channel-mode note killing
 * (CC120/123–127) belong to the pedal-aware timeline, RPN/NRPN
 * selection and data entry (CC6/38/98–101) to pitch-bend
 * sensitivity, and bank select (CC0/32) to program choice — none
 * of those emit points here. CC121 (reset all controllers) does:
 * it resets modulation and expression among the tracked
 * controllers, while volume, pan and balance survive it, per
 * MMA RP-015. Applying the curve inside rendered audio and
 * surfacing it in the editor UI remain separate wiring.
 *
 * Values are 14-bit throughout. Controllers CC1–CC11 in the
 * tracked set accept an LSB partner at CC+32 (modulation 33,
 * volume 39, pan 42, expression 43, …); an MSB entry resets the
 * fine part to zero until an LSB entry arrives, the same
 * convention the pitch-bend slice uses for data entry. Defaults
 * are the General MIDI power-on values (volume 100, expression
 * full, pan/balance/sound controllers centred, reverb send 40).
 */

import type { MidiFile, MidiNote } from './music-midi';

/** Tracked continuous controllers, by CC number. */
export const MIDI_TRACKED_CONTROLLERS = {
  1: 'modulation',
  2: 'breath',
  4: 'foot',
  5: 'portamentoTime',
  7: 'volume',
  8: 'balance',
  10: 'pan',
  11: 'expression',
  71: 'resonance',
  72: 'releaseTime',
  73: 'attackTime',
  74: 'brightness',
  75: 'decayTime',
  76: 'vibratoRate',
  77: 'vibratoDepth',
  78: 'vibratoDelay',
  91: 'reverb',
  92: 'tremolo',
  93: 'chorus',
  94: 'detune',
  95: 'phaser',
} as const;

export type MidiControllerName =
  (typeof MIDI_TRACKED_CONTROLLERS)[keyof typeof MIDI_TRACKED_CONTROLLERS];

/** CC121: reset all controllers (modulation + expression here). */
export const MIDI_RESET_ALL_CONTROLLERS = 121;

const CENTER_14 = 8192;
const MAX_14 = 16_383;

/** General MIDI power-on defaults, as 14-bit values. */
const DEFAULT_VALUES: Record<MidiControllerName, number> = {
  modulation: 0,
  breath: 0,
  foot: 0,
  portamentoTime: 0,
  volume: 100 << 7,
  balance: CENTER_14,
  pan: CENTER_14,
  expression: MAX_14,
  resonance: CENTER_14,
  releaseTime: CENTER_14,
  attackTime: CENTER_14,
  brightness: CENTER_14,
  decayTime: CENTER_14,
  vibratoRate: CENTER_14,
  vibratoDepth: CENTER_14,
  vibratoDelay: CENTER_14,
  reverb: 40 << 7,
  tremolo: 0,
  chorus: 0,
  detune: 0,
  phaser: 0,
};

/** Controllers reset by CC121 among the tracked set (RP-015). */
const RESET_BY_CC121: readonly MidiControllerName[] = ['modulation', 'expression'];

export interface MidiControllerState {
  /** Every tracked controller, 14-bit value 0..16383. */
  values: Record<MidiControllerName, number>;
  /** Normalised 0..1 shortcuts for the controllers a synth mixes with. */
  volume: number;
  expression: number;
  modulation: number;
  brightness: number;
  reverb: number;
  chorus: number;
  /** Pan as -1 (hard left) .. 0 (centre) .. ~+1 (hard right). */
  pan: number;
  /** Balance as -1 .. 0 .. ~+1, same convention as pan. */
  balance: number;
  /**
   * Linear channel gain from volume and expression, each squared
   * (the GM volume curve): `(volume/16383)^2 × (expression/16383)^2`.
   * Multiply by the note's velocity gain from the render schedule.
   */
  gain: number;
  /** Equal-power stereo gains for `pan`: centre is √2/2 each side. */
  panLeft: number;
  panRight: number;
}

export interface MidiControllerPoint {
  tick: number;
  channel: number;
  /** The CC that caused this point (121 for a reset). */
  controller: number;
  name: MidiControllerName | 'resetAllControllers';
  /** Full controller state on this channel after the event. */
  state: MidiControllerState;
}

export interface MidiControllerAutomation {
  /** Points per channel, each list in tick (then file) order. */
  byChannel: Map<number, MidiControllerPoint[]>;
  /** Channels that carry at least one point, ascending. */
  channels: number[];
}

export interface MidiNoteControllerSegment {
  startTick: number;
  endTick: number;
  state: MidiControllerState;
  /** `state.gain`, flattened for a synth loop. */
  gain: number;
  panLeft: number;
  panRight: number;
}

function snapshot(values: Record<MidiControllerName, number>): MidiControllerState {
  const volume = values.volume / MAX_14;
  const expression = values.expression / MAX_14;
  const pan = Math.min(1, Math.max(-1, (values.pan - CENTER_14) / CENTER_14));
  const angle = ((pan + 1) * Math.PI) / 4;
  return {
    values: { ...values },
    volume,
    expression,
    modulation: values.modulation / MAX_14,
    brightness: values.brightness / MAX_14,
    reverb: values.reverb / MAX_14,
    chorus: values.chorus / MAX_14,
    pan,
    balance: Math.min(1, Math.max(-1, (values.balance - CENTER_14) / CENTER_14)),
    gain: volume ** 2 * expression ** 2,
    panLeft: Math.cos(angle),
    panRight: Math.sin(angle),
  };
}

/** The General MIDI power-on controller state. */
export function midiControllerDefaults(): MidiControllerState {
  return snapshot({ ...DEFAULT_VALUES });
}

/**
 * Build the controller automation for every channel in `file`.
 * Events merge across tracks in tick order, stable in file order
 * within a tick (the same merge the note timeline uses), so a
 * controller sent at a note's start tick applies to that note and
 * one sent mid-note splits it.
 */
export function midiControllerAutomation(file: MidiFile): MidiControllerAutomation {
  const all = file.tracks.flatMap((track) => track.events).sort((a, b) => a.tick - b.tick);
  const states = new Map<number, Record<MidiControllerName, number>>();
  const byChannel = new Map<number, MidiControllerPoint[]>();
  const stateFor = (channel: number): Record<MidiControllerName, number> => {
    let state = states.get(channel);
    if (!state) {
      state = { ...DEFAULT_VALUES };
      states.set(channel, state);
    }
    return state;
  };
  const emit = (
    tick: number,
    channel: number,
    controller: number,
    name: MidiControllerPoint['name'],
    values: Record<MidiControllerName, number>,
  ) => {
    const points = byChannel.get(channel) ?? [];
    points.push({ tick, channel, controller, name, state: snapshot(values) });
    byChannel.set(channel, points);
  };

  for (const event of all) {
    if (event.kind !== 'control') continue;
    const value = Math.min(127, Math.max(0, Math.trunc(event.value)));
    if (event.controller === MIDI_RESET_ALL_CONTROLLERS) {
      const values = stateFor(event.channel);
      for (const name of RESET_BY_CC121) values[name] = DEFAULT_VALUES[name];
      emit(event.tick, event.channel, event.controller, 'resetAllControllers', values);
      continue;
    }
    // LSB partners live at MSB+32 for the CC1–CC11 tracked set.
    const msb =
      event.controller >= 33 && event.controller <= 43 ? event.controller - 32 : event.controller;
    const name = MIDI_TRACKED_CONTROLLERS[msb as keyof typeof MIDI_TRACKED_CONTROLLERS];
    if (!name) continue;
    const values = stateFor(event.channel);
    if (msb === event.controller) {
      // MSB entry: coarse value, fine part reset until an LSB arrives.
      values[name] = value << 7;
    } else {
      values[name] = (values[name] & 0x3f80) | value;
    }
    emit(event.tick, event.channel, event.controller, name, values);
  }
  return { byChannel, channels: [...byChannel.keys()].sort((a, b) => a - b) };
}

/**
 * Controller state on `channel` at `tick`: the last point at or
 * before the tick, or the GM defaults when none has arrived yet.
 */
export function midiControllerStateAt(
  automation: MidiControllerAutomation,
  channel: number,
  tick: number,
): MidiControllerState {
  const points = automation.byChannel.get(channel) ?? [];
  let current: MidiControllerState | undefined;
  for (const point of points) {
    if (point.tick > tick) break;
    current = point.state;
  }
  return current ?? midiControllerDefaults();
}

/**
 * The constant-controller segments one note sounds through: split
 * at every automation tick strictly inside the note, state taken
 * at each segment's start (so several controllers at one tick
 * collapse to the last). Segments tile `[startTick, endTick)`
 * exactly; a zero/negative-length note yields none.
 */
export function midiNoteControllerSegments(
  automation: MidiControllerAutomation,
  note: Pick<MidiNote, 'channel' | 'startTick' | 'endTick'>,
): MidiNoteControllerSegment[] {
  if (note.endTick <= note.startTick) return [];
  const boundaries = [
    ...new Set(
      (automation.byChannel.get(note.channel) ?? [])
        .map((point) => point.tick)
        .filter((tick) => tick > note.startTick && tick < note.endTick),
    ),
  ].sort((a, b) => a - b);
  const starts = [note.startTick, ...boundaries];
  return starts.map((startTick, index) => {
    const state = midiControllerStateAt(automation, note.channel, startTick);
    return {
      startTick,
      endTick: starts[index + 1] ?? note.endTick,
      state,
      gain: state.gain,
      panLeft: state.panLeft,
      panRight: state.panRight,
    };
  });
}

/**
 * MIDI pitch-bend automation (music parity, PLAN row 69): turn the
 * pitch-bend and RPN-0 (pitch-bend sensitivity) events a parsed
 * Standard MIDI File already carries into the per-channel bend
 * curve a synth or editor UI consumes — value, normalised bend and
 * bend in semitones at any tick, and the constant-bend segments a
 * single note sounds through.
 *
 * Pure and dependency-free, in its own module so it composes with
 * `music-midi.ts` (parser/timeline/schedule) without either side
 * owning the other's state. Bend is step-held, as MIDI sends it:
 * the last value at or before a tick is the value at that tick —
 * no invented interpolation. Sensitivity defaults to the General
 * MIDI ±2 semitones and follows RPN 0 data entry per channel
 * (CC101/CC100 select, CC6 coarse semitones, CC38 fine cents;
 * a coarse entry resets the fine part to zero until a fine entry
 * arrives, and the null RPN 127/127 deselects). A sensitivity
 * change while the wheel is off centre re-emits a point at that
 * tick, because the sounding bend changes even though the wheel
 * value does not. Applying the curve inside rendered audio and
 * surfacing it in the editor UI remain separate wiring.
 */

import type { MidiFile, MidiNote } from '@dockflow/plugin-music/functions/music-midi';

export const MIDI_PITCH_BEND_CENTER = 8192;
export const MIDI_PITCH_BEND_MAX = 16_383;
export const MIDI_DEFAULT_BEND_SENSITIVITY_SEMITONES = 2;

export interface MidiPitchBendPoint {
  tick: number;
  channel: number;
  /** Raw 14-bit wheel value, 0..16383, centre 8192. */
  value: number;
  /** (value - 8192) / 8192: -1 at full down, 0 centre, ~+1 full up. */
  normalized: number;
  /** Sensitivity in force at this point, semitones each way. */
  sensitivitySemitones: number;
  /** normalized × sensitivitySemitones. */
  semitones: number;
}

export interface MidiPitchBendAutomation {
  /** Points per channel, each list in tick (then file) order. */
  byChannel: Map<number, MidiPitchBendPoint[]>;
  /** Channels that carry at least one bend point, ascending. */
  channels: number[];
}

export interface MidiNoteBendSegment {
  startTick: number;
  endTick: number;
  semitones: number;
  /** Note frequency bent by `semitones`. */
  frequencyHz: number;
}

interface ChannelState {
  value: number;
  coarseSemitones: number;
  fineCents: number;
  /** Selected RPN as [msb, lsb]; undefined until both halves arrive. */
  rpnMsb: number | undefined;
  rpnLsb: number | undefined;
}

function point(tick: number, channel: number, state: ChannelState): MidiPitchBendPoint {
  const normalized = (state.value - MIDI_PITCH_BEND_CENTER) / MIDI_PITCH_BEND_CENTER;
  const sensitivitySemitones = state.coarseSemitones + state.fineCents / 100;
  return {
    tick,
    channel,
    value: state.value,
    normalized,
    sensitivitySemitones,
    semitones: normalized * sensitivitySemitones,
  };
}

/**
 * Build the bend automation for every channel in `file`. Events
 * merge across tracks in tick order, stable in file order within a
 * tick (the same merge the note timeline uses), so a bend sent at
 * a note's start tick applies to that note.
 */
export function midiPitchBendAutomation(file: MidiFile): MidiPitchBendAutomation {
  const all = file.tracks.flatMap((track) => track.events).sort((a, b) => a.tick - b.tick);
  const states = new Map<number, ChannelState>();
  const byChannel = new Map<number, MidiPitchBendPoint[]>();
  const stateFor = (channel: number): ChannelState => {
    let state = states.get(channel);
    if (!state) {
      state = {
        value: MIDI_PITCH_BEND_CENTER,
        coarseSemitones: MIDI_DEFAULT_BEND_SENSITIVITY_SEMITONES,
        fineCents: 0,
        rpnMsb: undefined,
        rpnLsb: undefined,
      };
      states.set(channel, state);
    }
    return state;
  };
  const emit = (tick: number, channel: number, state: ChannelState) => {
    const points = byChannel.get(channel) ?? [];
    points.push(point(tick, channel, state));
    byChannel.set(channel, points);
  };

  for (const event of all) {
    if (event.kind === 'pitch-bend') {
      const state = stateFor(event.channel);
      state.value = Math.min(MIDI_PITCH_BEND_MAX, Math.max(0, event.value));
      emit(event.tick, event.channel, state);
    } else if (event.kind === 'control') {
      const state = stateFor(event.channel);
      if (event.controller === 101) state.rpnMsb = event.value;
      else if (event.controller === 100) state.rpnLsb = event.value;
      else if (
        (event.controller === 6 || event.controller === 38) &&
        state.rpnMsb === 0 &&
        state.rpnLsb === 0
      ) {
        if (event.controller === 6) {
          state.coarseSemitones = event.value;
          state.fineCents = 0;
        } else {
          state.fineCents = event.value;
        }
        // The sounding bend moves with sensitivity alone; record it
        // even at centre so consumers see the sensitivity in force.
        emit(event.tick, event.channel, state);
      }
    }
  }

  return { byChannel, channels: [...byChannel.keys()].sort((a, b) => a - b) };
}

/**
 * The bend in force on `channel` at `tick`: the last point at or
 * before it, or a centred point at the default sensitivity when
 * the channel has not bent yet.
 */
export function midiPitchBendAt(
  automation: MidiPitchBendAutomation,
  channel: number,
  tick: number,
): MidiPitchBendPoint {
  const points = automation.byChannel.get(channel) ?? [];
  let current: MidiPitchBendPoint | undefined;
  for (const candidate of points) {
    if (candidate.tick > tick) break;
    current = candidate;
  }
  return (
    current ?? {
      tick,
      channel,
      value: MIDI_PITCH_BEND_CENTER,
      normalized: 0,
      sensitivitySemitones: MIDI_DEFAULT_BEND_SENSITIVITY_SEMITONES,
      semitones: 0,
    }
  );
}

/**
 * The constant-bend segments `note` sounds through: coverage of
 * [startTick, endTick] split at every bend point inside it, with
 * consecutive equal bends merged and the bent frequency a synth
 * renders each segment at. A note with no positive length has no
 * segments.
 */
export function midiNoteBendSegments(
  automation: MidiPitchBendAutomation,
  note: Pick<MidiNote, 'channel' | 'startTick' | 'endTick' | 'frequencyHz'>,
): MidiNoteBendSegment[] {
  if (note.endTick <= note.startTick) return [];
  const points = automation.byChannel.get(note.channel) ?? [];
  const boundaries = [
    note.startTick,
    ...points
      .map((candidate) => candidate.tick)
      .filter((tick) => tick > note.startTick && tick < note.endTick),
    note.endTick,
  ];
  const segments: MidiNoteBendSegment[] = [];
  for (let i = 0; i + 1 < boundaries.length; i++) {
    const startTick = boundaries[i] ?? note.startTick;
    const endTick = boundaries[i + 1] ?? note.endTick;
    if (endTick <= startTick) continue;
    const { semitones } = midiPitchBendAt(automation, note.channel, startTick);
    const last = segments[segments.length - 1];
    if (last && last.semitones === semitones && last.endTick === startTick) {
      last.endTick = endTick;
    } else {
      segments.push({
        startTick,
        endTick,
        semitones,
        frequencyHz: note.frequencyHz * 2 ** (semitones / 12),
      });
    }
  }
  return segments;
}

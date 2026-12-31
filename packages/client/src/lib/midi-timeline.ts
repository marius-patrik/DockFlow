import type {
  MidiEvent,
  MidiFile,
  MidiIssue,
  MidiNote,
  MidiTimeline,
} from '@dockflow/plugin-music/functions/music-midi';
import { tickToSeconds } from './music-midi-tick-to-seconds';

interface SoundingNote {
  tick: number;
  velocity: number;
  program: number;
  pan: number;
  channelGain: number;
  /** Note-off received while the sustain pedal (CC64) was down. */
  sustainHeld: boolean;
  /** Sounding when the sostenuto pedal (CC66) went down. */
  sostenutoCaptured: boolean;
  /** Note-off received while sostenuto-captured. */
  sostenutoHeld: boolean;
  /** A note-off has been received (pedal is the only thing holding it). */
  released: boolean;
}

interface ChannelState {
  program: number;
  volume: number;
  expression: number;
  pan: number;
  sustainDown: boolean;
  sostenutoDown: boolean;
}

/**
 * Merge all tracks into one note timeline: note-on/off pairs
 * (velocity-0 note-on is a note-off), program/volume/expression/pan
 * at note start, times in ticks and seconds. The sustain pedal
 * (CC64) holds released notes until it lifts; sostenuto (CC66)
 * holds only notes sounding when it went down; CC120 (all sound
 * off) ends a channel immediately, CC123 (all notes off) releases
 * every note as if keyed off, CC121 (reset controllers) lifts both
 * pedals. Notes still sounding at the last event end there; a
 * note-off with no sounding note is a named issue.
 */
export function midiTimeline(file: MidiFile): MidiTimeline {
  const issues: MidiIssue[] = [];
  const all = file.tracks.flatMap((track) => track.events).sort((a, b) => a.tick - b.tick);
  const tempos = all.flatMap((event) =>
    event.kind === 'tempo'
      ? [{ tick: event.tick, usPerQuarter: event.microsecondsPerQuarter }]
      : [],
  );
  const toSeconds = tickToSeconds(file, tempos);
  const durationTicks = all.reduce((max, event) => Math.max(max, event.tick), 0);
  const channels = new Map<number, ChannelState>();
  const channelState = (channel: number): ChannelState => {
    let state = channels.get(channel);
    if (!state) {
      state = {
        program: 0,
        volume: 100,
        expression: 127,
        pan: 64,
        sustainDown: false,
        sostenutoDown: false,
      };
      channels.set(channel, state);
    }
    return state;
  };
  const sounding = new Map<string, SoundingNote[]>();
  const notes: MidiNote[] = [];
  const finish = (channel: number, note: number, start: SoundingNote, endTick: number) => {
    notes.push({
      channel,
      note,
      velocity: start.velocity,
      program: start.program,
      startTick: start.tick,
      endTick: Math.max(endTick, start.tick),
      startSeconds: toSeconds(start.tick),
      endSeconds: toSeconds(Math.max(endTick, start.tick)),
      frequencyHz: 440 * 2 ** ((note - 69) / 12),
      pan: start.pan,
      channelGain: start.channelGain,
    });
  };
  /** Remove and finish every sounding entry on a channel matching `pick`. */
  const closeWhere = (channel: number, endTick: number, pick: (entry: SoundingNote) => boolean) => {
    for (const [key, queue] of sounding) {
      const [entryChannel, note] = key.split(':').map(Number);
      if (entryChannel !== channel) continue;
      for (let i = queue.length - 1; i >= 0; i--) {
        const entry = queue[i];
        if (entry && pick(entry)) {
          queue.splice(i, 1);
          finish(channel, note ?? 0, entry, endTick);
        }
      }
    }
  };
  /** A key release: finish now, or let a pedal hold the note. */
  const release = (channel: number, entry: SoundingNote, tick: number, note: number) => {
    const state = channelState(channel);
    entry.released = true;
    if (state.sustainDown) entry.sustainHeld = true;
    if (entry.sostenutoCaptured) entry.sostenutoHeld = true;
    if (!entry.sustainHeld && !entry.sostenutoHeld) {
      const queue = sounding.get(`${channel}:${note}`) ?? [];
      const index = queue.indexOf(entry);
      if (index >= 0) queue.splice(index, 1);
      finish(channel, note, entry, tick);
    }
  };
  const liftSustain = (channel: number, tick: number) => {
    channelState(channel).sustainDown = false;
    closeWhere(channel, tick, (entry) => {
      if (!entry.sustainHeld) return false;
      entry.sustainHeld = false;
      return !entry.sostenutoHeld;
    });
  };
  const liftSostenuto = (channel: number, tick: number) => {
    channelState(channel).sostenutoDown = false;
    closeWhere(channel, tick, (entry) => {
      entry.sostenutoCaptured = false;
      if (!entry.sostenutoHeld) return false;
      entry.sostenutoHeld = false;
      return !entry.sustainHeld;
    });
  };
  const applyControl = (event: Extract<MidiEvent, { kind: 'control' }>) => {
    const state = channelState(event.channel);
    const down = event.value >= 64;
    switch (event.controller) {
      case 7:
        state.volume = event.value;
        break;
      case 10:
        state.pan = event.value;
        break;
      case 11:
        state.expression = event.value;
        break;
      case 64:
        if (down) state.sustainDown = true;
        else liftSustain(event.channel, event.tick);
        break;
      case 66:
        if (down && !state.sostenutoDown) {
          state.sostenutoDown = true;
          closeWhere(event.channel, event.tick, (entry) => {
            if (!entry.released) entry.sostenutoCaptured = true;
            return false;
          });
        } else if (!down) {
          liftSostenuto(event.channel, event.tick);
        }
        break;
      case 120:
        closeWhere(event.channel, event.tick, () => true);
        break;
      case 121:
        liftSustain(event.channel, event.tick);
        liftSostenuto(event.channel, event.tick);
        state.volume = 100;
        state.expression = 127;
        state.pan = 64;
        break;
      case 123: {
        const held: Array<{ note: number; entry: SoundingNote }> = [];
        for (const [key, queue] of sounding) {
          const [entryChannel, note] = key.split(':').map(Number);
          if (entryChannel !== event.channel) continue;
          for (const entry of queue) {
            if (!entry.released) held.push({ note: note ?? 0, entry });
          }
        }
        for (const { note, entry } of held) release(event.channel, entry, event.tick, note);
        break;
      }
      default:
        break;
    }
  };
  for (const event of all) {
    if (event.kind === 'program') {
      channelState(event.channel).program = event.program;
    } else if (event.kind === 'note-on') {
      const state = channelState(event.channel);
      const key = `${event.channel}:${event.note}`;
      const queue = sounding.get(key) ?? [];
      queue.push({
        tick: event.tick,
        velocity: event.velocity,
        program: state.program,
        // CC10: 0 hard left, 64 centre, 127 hard right.
        pan: Math.max(-1, Math.min(1, (state.pan - 64) / 64)),
        channelGain: (state.volume / 127) * (state.expression / 127),
        sustainHeld: false,
        sostenutoCaptured: false,
        sostenutoHeld: false,
        released: false,
      });
      sounding.set(key, queue);
    } else if (event.kind === 'note-off') {
      const queue = sounding.get(`${event.channel}:${event.note}`) ?? [];
      const entry = queue.find((candidate) => !candidate.released);
      if (!entry) {
        issues.push({
          code: 'unmatched-note-off',
          message: `Note-off for note ${event.note} on channel ${event.channel} at tick ${event.tick} has no note-on.`,
        });
      } else {
        release(event.channel, entry, event.tick, event.note);
      }
    } else if (event.kind === 'control') {
      applyControl(event);
    }
  }
  for (const [key, queue] of sounding) {
    const [channel, note] = key.split(':').map(Number);
    for (const entry of queue) finish(channel ?? 0, note ?? 0, entry, durationTicks);
  }
  notes.sort((a, b) => a.startTick - b.startTick || a.channel - b.channel || a.note - b.note);
  return {
    notes,
    durationTicks,
    durationSeconds: toSeconds(durationTicks),
    channels: [...new Set(notes.map((note) => note.channel))].sort((a, b) => a - b),
    issues,
  };
}

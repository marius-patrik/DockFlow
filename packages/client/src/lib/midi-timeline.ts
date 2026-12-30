import type { MidiFile, MidiIssue, MidiNote, MidiTimeline } from '@dockflow/plugin-music/functions/music-midi';
import { tickToSeconds } from './music-midi-tick-to-seconds';

/**
 * Merge all tracks into one note timeline: note-on/off pairs
 * (velocity-0 note-on is a note-off), program at note start, times
 * in ticks and seconds. Notes still sounding at the last event end
 * there; a note-off with no sounding note is a named issue.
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
  const programs = new Map<number, number>();
  const sounding = new Map<string, Array<{ tick: number; velocity: number; program: number }>>();
  const notes: MidiNote[] = [];
  const close = (channel: number, note: number, endTick: number) => {
    const queue = sounding.get(`${channel}:${note}`);
    const start = queue?.shift();
    if (!start) {
      issues.push({
        code: 'unmatched-note-off',
        message: `Note-off for note ${note} on channel ${channel} at tick ${endTick} has no note-on.`,
      });
      return;
    }
    notes.push({
      channel,
      note,
      velocity: start.velocity,
      program: start.program,
      startTick: start.tick,
      endTick,
      startSeconds: toSeconds(start.tick),
      endSeconds: toSeconds(endTick),
      frequencyHz: 440 * 2 ** ((note - 69) / 12),
    });
  };
  for (const event of all) {
    if (event.kind === 'program') programs.set(event.channel, event.program);
    else if (event.kind === 'note-on') {
      const key = `${event.channel}:${event.note}`;
      const queue = sounding.get(key) ?? [];
      queue.push({
        tick: event.tick,
        velocity: event.velocity,
        program: programs.get(event.channel) ?? 0,
      });
      sounding.set(key, queue);
    } else if (event.kind === 'note-off') {
      close(event.channel, event.note, event.tick);
    }
  }
  for (const [key, queue] of sounding) {
    const [channel, note] = key.split(':').map(Number);
    while (queue.length > 0) close(channel ?? 0, note ?? 0, durationTicks);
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

import type {
  MidiFile,
  MidiIssue,
  MidiRenderVoice,
} from '@dockflow/plugin-music/functions/music-midi';
import { midiTimeline } from './midi-timeline';

/**
 * Sample-accurate render schedule a synth consumes: every timeline
 * note with start/end samples at `sampleRate` and velocity gain.
 * Rendering those voices to audio remains the synth decision.
 */
export function midiRenderSchedule(
  file: MidiFile,
  sampleRate: number,
): { voices: MidiRenderVoice[]; totalSamples: number; issues: MidiIssue[] } {
  const timeline = midiTimeline(file);
  const voices = timeline.notes.map((note) => ({
    ...note,
    startSample: Math.round(note.startSeconds * sampleRate),
    endSample: Math.round(note.endSeconds * sampleRate),
    gain: (note.velocity / 127) ** 2,
  }));
  return {
    voices,
    totalSamples: Math.ceil(timeline.durationSeconds * sampleRate),
    issues: timeline.issues,
  };
}

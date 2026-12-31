import { formatTimestamp } from './format-timestamp';
import type { Cue } from './video-more';

/** Copyable transcript, optionally with [m:ss] prefixes. */
export function formatTranscript(cues: Cue[], withTimestamps: boolean): string {
  return cues
    .map((cue) => (withTimestamps ? `[${formatTimestamp(cue.startSec)}] ${cue.text}` : cue.text))
    .join('\n');
}

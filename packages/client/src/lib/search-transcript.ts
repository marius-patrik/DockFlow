import { foldText } from './fold-text';
import type { Cue, TranscriptHit } from './video-more';

/** Diacritics-insensitive multi-word transcript search. */
export function searchTranscript(cues: Cue[], query: string, limit = 100): TranscriptHit[] {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const hits: TranscriptHit[] = [];
  cues.forEach((cue, index) => {
    const folded = foldText(cue.text);
    if (words.every((word) => folded.includes(word))) hits.push({ ...cue, index });
  });
  return hits.slice(0, Math.max(1, limit));
}

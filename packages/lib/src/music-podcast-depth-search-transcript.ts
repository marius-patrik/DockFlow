import { foldForSearch } from '@dockflow/lib/fold-for-search';
import type { TranscriptCue, TranscriptHit } from '@dockflow/lib/music-podcast-depth';

/** Diacritics-folded transcript search; hits carry the seek target. */
export function searchTranscript(
  cues: TranscriptCue[],
  query: string,
  limit = 50,
): TranscriptHit[] {
  const needle = foldForSearch(query.trim());
  if (!needle) return [];
  const hits: TranscriptHit[] = [];
  cues.forEach((cue, cueIndex) => {
    if (hits.length >= Math.max(1, Math.min(500, limit))) return;
    const folded = foldForSearch(cue.text);
    const at = folded.indexOf(needle);
    if (at < 0) return;
    const from = Math.max(0, at - 40);
    const snippet = `${from > 0 ? '…' : ''}${cue.text.slice(from, at + needle.length + 40)}${at + needle.length + 40 < cue.text.length ? '…' : ''}`;
    hits.push({ cueIndex, startSec: cue.startSec, speaker: cue.speaker, snippet });
  });
  return hits;
}

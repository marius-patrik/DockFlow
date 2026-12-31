import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { type CaptionCue, MAX_CUES } from './music-accessibility';
import { stripCaptionMarkup } from './music-accessibility-strip-caption-markup';

export function parseTranscriptJson(text: string): CaptionCue[] | null {
  try {
    const parsed = JSON.parse(text) as {
      segments?: Array<{
        startTime?: number;
        endTime?: number;
        body?: string | undefined;
        text?: string | undefined;
        speaker?: string;
      }>;
    };
    if (!Array.isArray(parsed.segments)) return null;
    const cues: CaptionCue[] = [];
    for (const segment of parsed.segments.slice(0, MAX_CUES)) {
      const body = stripCaptionMarkup(String(segment.body ?? segment.text ?? ''));
      if (!body) continue;
      const startSec = Math.max(0, Number(segment.startTime ?? 0) || 0);
      const endSec = Math.max(startSec, Number(segment.endTime ?? startSec) || startSec);
      cues.push({ startSec, endSec, text: body, speaker: String(segment.speaker ?? '') });
    }
    return cues;
  } catch (error) {
    ignoreCaughtError(
      'parse transcript json',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}

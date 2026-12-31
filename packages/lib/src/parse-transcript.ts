import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { TranscriptCue } from '@dockflow/lib/music-podcast-depth';
import { finiteNumber } from '@dockflow/lib/music-podcast-depth-finite-number';
import { isRecord } from '@dockflow/lib/music-podcast-depth-is-record';
import { parseTimestamp } from '@dockflow/lib/music-podcast-depth-parse-timestamp';

function parseTimedText(text: string): TranscriptCue[] {
  const cues: TranscriptCue[] = [];
  const blocks = text.replace(/\r\n/g, '\n').split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => line.trim().length > 0);
    const timingIndex = lines.findIndex((line) => line.includes('-->'));
    if (timingIndex < 0) continue;
    const timing = lines[timingIndex] ?? '';
    const [startRaw, endRaw] = timing.split('-->').map((part) => part.trim().split(/\s+/)[0] ?? '');
    const startSec = parseTimestamp(startRaw ?? '');
    if (startSec === null) continue;
    let body = lines
      .slice(timingIndex + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    let speaker = '';
    const speakerMatch = body.match(/^([A-Z][\w .'-]{0,40}):\s+(.*)$/);
    if (speakerMatch) {
      speaker = (speakerMatch[1] ?? '').trim();
      body = speakerMatch[2] ?? body;
    }
    if (!body) continue;
    cues.push({
      startSec,
      endSec: parseTimestamp(endRaw ?? ''),
      speaker,
      text: body.slice(0, 2000),
    });
  }
  return cues;
}

function parseTranscriptJson(text: string): TranscriptCue[] | null {
  try {
    const data: unknown = JSON.parse(text);
    const segments = isRecord(data) && Array.isArray(data.segments) ? data.segments : null;
    if (!segments) return null;
    const cues: TranscriptCue[] = [];
    for (const raw of segments.slice(0, 10000)) {
      if (!isRecord(raw)) continue;
      const startSec = finiteNumber(raw.startTime);
      const body = typeof raw.body === 'string' ? raw.body.trim() : '';
      if (startSec === null || startSec < 0 || !body) continue;
      const endSec = finiteNumber(raw.endTime);
      cues.push({
        startSec,
        endSec: endSec !== null && endSec > startSec ? endSec : null,
        speaker: typeof raw.speaker === 'string' ? raw.speaker.trim().slice(0, 80) : '',
        text: body.slice(0, 2000),
      });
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

/** SRT / WebVTT / Podcasting 2.0 JSON transcript, auto-detected. */
export function parseTranscript(text: string): {
  format: 'srt' | 'vtt' | 'json' | 'unknown';
  cues: TranscriptCue[];
} {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    const cues = parseTranscriptJson(trimmed);
    if (cues) return { format: 'json', cues: cues.sort((a, b) => a.startSec - b.startSec) };
  }
  const cues = parseTimedText(trimmed).sort((a, b) => a.startSec - b.startSec);
  if (cues.length === 0) return { format: 'unknown', cues: [] };
  return { format: trimmed.startsWith('WEBVTT') ? 'vtt' : 'srt', cues };
}

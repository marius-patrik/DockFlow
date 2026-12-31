import type { CaptionCue, CaptionFormat } from './music-accessibility';
import { parseTimedBlocks } from './music-accessibility-parse-timed-blocks';
import { parseTranscriptJson } from './music-accessibility-parse-transcript-json';
import { sortCues } from './music-accessibility-sort-cues';
import { stripCaptionMarkup } from './music-accessibility-strip-caption-markup';

export function parseCaptions(raw: string): { format: CaptionFormat; cues: CaptionCue[] } {
  const text = raw.replace(/^﻿/, '').trim();
  if (!text) return { format: 'plain', cues: [] };
  if (text.startsWith('{') || text.startsWith('[')) {
    const cues = parseTranscriptJson(text);
    if (cues) return { format: 'json', cues: sortCues(cues) };
  }
  if (/^WEBVTT/i.test(text)) return { format: 'vtt', cues: sortCues(parseTimedBlocks(text)) };
  if (text.includes('-->')) return { format: 'srt', cues: sortCues(parseTimedBlocks(text)) };
  const plain = stripCaptionMarkup(text).slice(0, 200_000);
  return {
    format: 'plain',
    cues: plain ? [{ startSec: 0, endSec: 0, text: plain, speaker: '' }] : [],
  };
}

import type { CueSheet, CueTrack } from './music-formats';
import { cueQuoted } from './music-formats-cue-quoted';
import { cueTime } from './music-formats-cue-time';

/** Parse a CUE sheet into virtual tracks. INDEX 01 is the track
 *  start; INDEX 00 (pregap) ends the previous track. */
export function parseCueSheet(text: string): CueSheet {
  const sheet: CueSheet = { album: '', performer: '', file: '', tracks: [] };
  let current: (CueTrack & { pregapMs: number | null }) | null = null;
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const upper = line.toUpperCase();
    if (upper.startsWith('FILE ')) {
      sheet.file = cueQuoted(line);
    } else if (upper.startsWith('TRACK ')) {
      const number = Number(line.split(/\s+/)[1]);
      current = {
        number: Number.isFinite(number) ? number : sheet.tracks.length + 1,
        title: '',
        performer: '',
        startMs: 0,
        endMs: null,
        pregapMs: null,
      };
      sheet.tracks.push(current);
    } else if (upper.startsWith('TITLE ')) {
      if (current) current.title = cueQuoted(line);
      else sheet.album = cueQuoted(line);
    } else if (upper.startsWith('PERFORMER ')) {
      if (current) current.performer = cueQuoted(line);
      else sheet.performer = cueQuoted(line);
    } else if (upper.startsWith('INDEX ') && current) {
      const parts = line.split(/\s+/);
      const at = cueTime(parts[2] ?? '');
      if (at === null) continue;
      if (parts[1] === '01') current.startMs = at;
      else if (parts[1] === '00') current.pregapMs = at;
    }
  }
  sheet.tracks.sort((a, b) => a.number - b.number);
  for (let index = 0; index < sheet.tracks.length; index += 1) {
    const track = sheet.tracks[index] as CueTrack & { pregapMs: number | null };
    const next = sheet.tracks[index + 1] as (CueTrack & { pregapMs: number | null }) | undefined;
    track.endMs = next ? (next.pregapMs ?? next.startMs) : null;
    if (!track.title) track.title = `Track ${track.number}`;
    if (!track.performer) track.performer = sheet.performer;
    delete (track as { pregapMs?: number | null }).pregapMs;
  }
  return sheet;
}

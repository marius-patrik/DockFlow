import {
  type MidiFile,
  type MidiIssue,
  type MidiTrack,
  Reader,
} from '@dockflow/plugin-music/functions/music-midi';
import { parseTrack } from './music-midi-parse-track';

/** Parse a Standard MIDI File (formats 0, 1 and 2). */
export function parseMidiFile(bytes: Uint8Array): {
  ok: boolean;
  issues: MidiIssue[];
  file: MidiFile | undefined;
} {
  const issues: MidiIssue[] = [];
  const reader = new Reader(bytes);
  if (reader.ascii(4) !== 'MThd') {
    return {
      ok: false,
      issues: [{ code: 'bad-magic', message: 'File does not start with an MThd header chunk.' }],
      file: undefined,
    };
  }
  const headerLength = reader.u32();
  const format = reader.u16();
  const trackCount = reader.u16();
  const division = reader.u16();
  if (
    headerLength === undefined ||
    format === undefined ||
    trackCount === undefined ||
    division === undefined ||
    headerLength < 6 ||
    reader.take(headerLength - 6) === undefined
  ) {
    return {
      ok: false,
      issues: [{ code: 'truncated', message: 'MThd header chunk is truncated.' }],
      file: undefined,
    };
  }
  if (format > 2) {
    issues.push({ code: 'unsupported-format', message: `MIDI format ${format} is not 0, 1 or 2.` });
    return { ok: false, issues, file: undefined };
  }
  let ticksPerQuarter: number | undefined;
  let smpte: MidiFile['smpte'];
  if (division & 0x8000) {
    const framesPerSecond = 256 - ((division >> 8) & 0xff);
    const ticksPerFrame = division & 0xff;
    if (framesPerSecond <= 0 || ticksPerFrame === 0) {
      issues.push({ code: 'invalid-division', message: `SMPTE division ${division} is invalid.` });
      return { ok: false, issues, file: undefined };
    }
    smpte = { framesPerSecond, ticksPerFrame };
  } else if (division === 0) {
    issues.push({ code: 'invalid-division', message: 'Ticks-per-quarter division is zero.' });
    return { ok: false, issues, file: undefined };
  } else {
    ticksPerQuarter = division;
  }
  const tracks: MidiTrack[] = [];
  while (tracks.length < trackCount) {
    const chunkType = reader.ascii(4);
    const chunkLength = reader.u32();
    const chunk = chunkLength === undefined ? undefined : reader.take(chunkLength);
    if (chunkType === undefined || chunk === undefined) {
      issues.push({
        code: 'truncated',
        message: `Expected ${trackCount} track chunks, found ${tracks.length}.`,
      });
      return { ok: false, issues, file: undefined };
    }
    if (chunkType === 'MTrk') tracks.push(parseTrack(chunk, issues));
  }
  return {
    ok: issues.length === 0,
    issues,
    file: { format, ticksPerQuarter, smpte, tracks },
  };
}

import type { CueSheet, CueTrack } from './video-disc';
import { msfToSec } from './video-disc-msf-to-sec';

export function parseCueSheet(text: string): CueSheet {
  const sheet: CueSheet = { file: null, performer: null, title: null, tracks: [] };
  let current: CueTrack | null = null;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    const quoted = (kw: string) => {
      const m = new RegExp(`^${kw}\\s+"([^"]*)"`, 'i').exec(trimmed);
      return m?.[1] ?? null;
    };
    if (/^FILE\s/i.test(trimmed)) sheet.file = quoted('FILE') ?? trimmed.split(/\s+/)[1] ?? null;
    else if (/^TRACK\s/i.test(trimmed)) {
      const num = Number(trimmed.split(/\s+/)[1] ?? sheet.tracks.length + 1);
      current = { number: num, title: null, performer: null, startSec: 0 };
      sheet.tracks.push(current);
    } else if (/^INDEX\s+0?1\s/i.test(trimmed) && current) {
      const msf = /(\d+):(\d+):(\d+)/.exec(trimmed);
      if (msf) current.startSec = msfToSec(Number(msf[1]), Number(msf[2]), Number(msf[3]));
    } else if (/^TITLE\s/i.test(trimmed)) {
      if (current) current.title = quoted('TITLE');
      else sheet.title = quoted('TITLE');
    } else if (/^PERFORMER\s/i.test(trimmed)) {
      if (current) current.performer = quoted('PERFORMER');
      else sheet.performer = quoted('PERFORMER');
    }
  }
  return sheet;
}

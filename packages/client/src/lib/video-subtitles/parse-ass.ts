import type { Cue } from '../video-more';
import { assTime } from './ass-time';
import { cleanText } from './clean-text';

export function parseAss(content: string): Cue[] {
  const cues: Cue[] = [];
  let fields: string[] = [
    'layer',
    'start',
    'end',
    'style',
    'name',
    'marginl',
    'marginr',
    'marginv',
    'effect',
    'text',
  ];
  for (const line of content.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^Format:/i.test(line)) {
      fields = line
        .slice(7)
        .split(',')
        .map((f) => f.trim().toLowerCase());
      continue;
    }
    if (!/^Dialogue:/i.test(line)) continue;
    const rest = line.slice(9);
    const parts: string[] = [];
    let current = '';
    for (const ch of rest) {
      if (ch === ',' && parts.length < fields.length - 1) {
        parts.push(current);
        current = '';
      } else current += ch;
    }
    parts.push(current);
    const get = (name: string) => parts[fields.indexOf(name)] ?? '';
    const startSec = assTime(get('start'));
    const endSec = assTime(get('end'));
    const text = cleanText(get('text'));
    if (startSec !== null && endSec !== null && text) cues.push({ startSec, endSec, text });
  }
  return cues;
}

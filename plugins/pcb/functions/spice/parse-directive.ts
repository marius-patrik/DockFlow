import { parseSpiceValue } from './parse-spice-value';
import type { SimAnalysis } from './spice-types';

/** Parse a directive typed as schematic text, e.g. `.tran 1u 10m`. */
export function parseDirective(text: string): SimAnalysis | null {
  const parts = text.trim().toLowerCase().split(/\s+/);
  const head = parts[0];
  const value = (index: number) => parseSpiceValue(parts[index] ?? '') ?? Number.NaN;
  if (head === '.op') return { kind: 'op' };
  if (head === '.dc' && parts.length >= 5) {
    return {
      kind: 'dc',
      source: (parts[1] ?? '').toUpperCase(),
      start: value(2),
      stop: value(3),
      step: value(4),
    };
  }
  if ((head === '.ac' || head === '.disto') && parts.length >= 5) {
    const sweep = parts[1] === 'oct' || parts[1] === 'lin' ? parts[1] : 'dec';
    const base = { sweep, points: value(2), startFreq: value(3), stopFreq: value(4) } as const;
    return head === '.ac' ? { kind: 'ac', ...base } : { kind: 'disto', ...base };
  }
  if (head === '.tran' && parts.length >= 3) {
    return {
      kind: 'tran',
      step: value(1),
      stop: value(2),
      start: parts[3] && parts[3] !== 'uic' ? value(3) : 0,
      uic: parts.includes('uic'),
    };
  }
  if (head === '.tf' && parts.length >= 3) {
    return {
      kind: 'tf',
      output: (parts[1] ?? '').replace(/^v\(|\)$/g, ''),
      source: (parts[2] ?? '').toUpperCase(),
    };
  }
  return null;
}

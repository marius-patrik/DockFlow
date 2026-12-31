import type { KeyRelation } from './music-automix';
import { splitCamelot } from './music-automix-split-camelot';
import { parseCamelot } from './parse-camelot';

export function keyRelation(from: string, to: string): KeyRelation {
  const a = parseCamelot(from);
  const b = parseCamelot(to);
  if (!a || !b) return 'unknown';
  if (a === b) return 'same';
  const left = splitCamelot(a);
  const right = splitCamelot(b);
  const step = (((right.num - left.num) % 12) + 12) % 12;
  if (left.num === right.num) return 'relative';
  if (left.letter === right.letter && (step === 1 || step === 11)) return 'adjacent';
  if (left.letter === right.letter && step === 2) return 'energy-boost';
  if (left.letter !== right.letter && (step === 1 || step === 11)) return 'mood-shift';
  return 'clash';
}

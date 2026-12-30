import type { GeneratorOptions } from './generator-options';
import { randomIndex } from './random-index';

const CHAR_SETS = {
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.<>?',
};
const AMBIGUOUS = /[Il1O0|`'"]/g;

export function generatePassword(options: GeneratorOptions): string {
  const sets = (Object.keys(CHAR_SETS) as Array<keyof typeof CHAR_SETS>)
    .filter((key) => options[key])
    .map((key) => (options.avoidAmbiguous ? CHAR_SETS[key].replace(AMBIGUOUS, '') : CHAR_SETS[key]))
    .filter((set) => set.length > 0);
  if (sets.length === 0) throw new Error('Select at least one character set');
  const alphabet = sets.join('');
  const length = Math.max(options.length, sets.length);
  const chars: string[] = [];
  // Guarantee at least one character from every selected set, then fill.
  for (const set of sets) chars.push(set[randomIndex(set.length)] ?? '');
  while (chars.length < length) chars.push(alphabet[randomIndex(alphabet.length)] ?? '');
  // Fisher–Yates shuffle so guaranteed characters are not at the front.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}

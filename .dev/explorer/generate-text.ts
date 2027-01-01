/**
 * Free-text equivalence classes + seeded random text (#1735).
 *
 * Every text input in the client is exercised against the same class
 * list: empty, whitespace, short, typical, exactly-max, over-max,
 * unicode, path-like, number-like, invalid-for-its-type, multiline,
 * plus seeded random strings. `kind` says what the field claims to
 * hold, which decides what "invalid typed" means for it.
 */

import * as fc from 'fast-check';
import { deriveSeed, normalizeSeed, SeededRng } from './generate-seed';
import type { EquivalenceClass, Expectation, GeneratedCase } from './generate-types';

export type TextKind =
  'plain' | 'path' | 'number' | 'email' | 'url' | 'identifier' | 'date' | 'color' | 'password';

export const TEXT_CLASSES: readonly EquivalenceClass[] = [
  { id: 'empty', description: 'empty string' },
  { id: 'whitespace', description: 'spaces/tabs/newlines only' },
  { id: 'short', description: 'single character' },
  { id: 'typical', description: 'ordinary valid value for the kind' },
  { id: 'max', description: 'exactly maxLength code points' },
  { id: 'over-max', description: 'maxLength + 1 code points' },
  { id: 'unicode', description: 'diacritics, CJK, emoji, combining marks, RTL' },
  { id: 'path-like', description: 'relative/absolute/traversal/Windows paths' },
  { id: 'number-like', description: 'numeric-looking strings in many notations' },
  { id: 'invalid-typed', description: 'invalid for the declared kind' },
  { id: 'multiline', description: 'embedded LF and CRLF line breaks' },
  { id: 'random', description: 'seeded random strings across alphabets/lengths' },
];

export interface TextOptions {
  seed?: number | string;
  /** Declared field kind; decides typical/invalid values. Default plain. */
  kind?: TextKind;
  /** Field length limit in code points. Default 255. */
  maxLength?: number;
  /** Number of seeded random cases after the class representatives. */
  randomCount?: number;
}

const TYPICAL: Record<TextKind, string> = {
  plain: 'Explorer sample',
  path: 'folder/file.txt',
  number: '42',
  email: 'explorer@example.com',
  url: 'https://example.com/path?q=1',
  identifier: 'explorer_sample-1',
  date: '2026-01-15',
  color: '#3366ff',
  password: 'correct horse battery staple',
};

const INVALID: Record<TextKind, string> = {
  plain: '\u0000control\u0007chars',
  path: '../\u0000/escape',
  number: '12a.3.4',
  email: 'not-an-email@@',
  url: '://missing scheme',
  identifier: '9 starts with digit!',
  date: '2026-02-30',
  color: '#gggggg',
  password: '',
};

const UNICODE = 'Příliš žluťoučký kůň — 日本語テスト 🎉 e\u0301 مرحبا';
const PATH_LIKE = '../etc/passwd';
const NUMBER_LIKE = '-0.5e10';

/** Truncate/pad to exactly `length` code points by repeating `unit`. */
function exactLength(unit: string, length: number): string {
  const chars = [...unit];
  if (chars.length === 0 || length === 0) return '';
  let out = '';
  while ([...out].length < length) out += unit;
  return [...out].slice(0, length).join('');
}

function classValue(
  classId: string,
  kind: TextKind,
  maxLength: number,
): { value: string; expectation: Expectation } {
  switch (classId) {
    case 'empty':
      return { value: '', expectation: 'boundary' };
    case 'whitespace':
      return { value: ' \t  ', expectation: 'boundary' };
    case 'short':
      return { value: kind === 'number' ? '7' : 'a', expectation: 'valid' };
    case 'typical':
      return { value: TYPICAL[kind], expectation: 'valid' };
    case 'max':
      return { value: exactLength('x', maxLength), expectation: 'boundary' };
    case 'over-max':
      return { value: exactLength('x', maxLength + 1), expectation: 'invalid' };
    case 'unicode':
      return { value: UNICODE, expectation: 'valid' };
    case 'path-like':
      return { value: PATH_LIKE, expectation: kind === 'path' ? 'boundary' : 'invalid' };
    case 'number-like':
      return { value: NUMBER_LIKE, expectation: kind === 'number' ? 'valid' : 'boundary' };
    case 'invalid-typed':
      return { value: INVALID[kind], expectation: 'invalid' };
    case 'multiline':
      return { value: 'first line\nsecond line\r\nthird line', expectation: 'boundary' };
    default:
      throw new Error(`unknown text class: ${classId}`);
  }
}

const RANDOM_ALPHABETS = [
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  'abc XYZ_-.@/\\:;!?#%&*+=<>',
  'áéíóúýčďěňřšťžů日本語🎉🚀',
  '0123456789.eE+-xXaF_',
  ' \t\nabc',
];

/**
 * All text cases for one field: one representative per equivalence
 * class (in TEXT_CLASSES order, random last), then `randomCount`
 * seeded random strings. Same seed + options => identical list.
 */
export function generateTextCases(options: TextOptions = {}): GeneratedCase<string>[] {
  const kind = options.kind ?? 'plain';
  const maxLength = options.maxLength ?? 255;
  const randomCount = options.randomCount ?? 8;
  if (!Number.isInteger(maxLength) || maxLength < 1) {
    throw new RangeError(`maxLength must be a positive integer, got ${maxLength}`);
  }
  if (!Number.isInteger(randomCount) || randomCount < 0) {
    throw new RangeError(`randomCount must be a non-negative integer, got ${randomCount}`);
  }
  const rng = new SeededRng(deriveSeed(normalizeSeed(options.seed), `text:${kind}:${maxLength}`));
  const seed = normalizeSeed(options.seed);
  const cases: GeneratedCase<string>[] = [];
  for (const cls of TEXT_CLASSES) {
    if (cls.id === 'random') continue;
    const { value, expectation } = classValue(cls.id, kind, maxLength);
    cases.push(makeCase(cases.length, cls.id, seed, expectation, value));
  }
  for (let i = 0; i < randomCount; i++) {
    const alphabet = rng.pick(RANDOM_ALPHABETS);
    // Lengths deliberately straddle the boundary: 0..max+2, biased small.
    const length = rng.bool() ? rng.int(0, 24) : rng.int(0, maxLength + 2);
    cases.push(makeCase(cases.length, 'random', seed, 'boundary', rng.string(length, alphabet)));
  }
  return cases;
}

function makeCase(
  index: number,
  classId: string,
  seed: number,
  expectation: Expectation,
  value: string,
): GeneratedCase<string> {
  return {
    id: `text:${classId}:${index}`,
    domain: 'text',
    classId,
    index,
    seed,
    expectation,
    value,
  };
}

/**
 * fast-check arbitrary over the same space: class representatives plus
 * grapheme strings up to over-max, for property runs and shrinking.
 */
export function textArbitrary(options: TextOptions = {}): fc.Arbitrary<string> {
  const kind = options.kind ?? 'plain';
  const maxLength = options.maxLength ?? 255;
  const representatives = TEXT_CLASSES.filter((c) => c.id !== 'random').map(
    (c) => classValue(c.id, kind, maxLength).value,
  );
  return fc.oneof(
    fc.constantFrom(...representatives),
    fc.string({ unit: 'grapheme', maxLength: maxLength + 1 }),
    fc.stringMatching(/^[A-Za-z0-9 _.\-/@:]{0,64}$/),
  );
}

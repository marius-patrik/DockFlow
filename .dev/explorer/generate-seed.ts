/**
 * Deterministic seeded randomness for explorer generation (#1735).
 *
 * The synchronous core is a mulberry32 PRNG: same seed, same stream, on
 * every platform and run, with no async step in the explorer loop.
 * fast-check arbitraries are exported alongside (see generate-text.ts /
 * generate-settings.ts) and `sampleWithFastCheck` bridges to
 * `fc.sample` with the same recorded seed for property-style random
 * cases and shrinking by the oracle unit.
 */

import * as fc from 'fast-check';
import type { SeedRecord } from './generate-types';

/** Default seed when a caller does not pin one. Recorded in manifests. */
export const DEFAULT_SEED = 1735;

/** FNV-1a 32-bit hash of a string, as an unsigned 32-bit integer. */
export function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Normalise a numeric or string seed to an unsigned 32-bit integer. */
export function normalizeSeed(seed: number | string | undefined): number {
  if (seed === undefined) return DEFAULT_SEED;
  if (typeof seed === 'string') return hashString(seed);
  if (!Number.isFinite(seed)) throw new RangeError(`explorer seed must be finite, got ${seed}`);
  return Math.trunc(seed) >>> 0;
}

export function seedRecord(seed: number | string | undefined, label = ''): SeedRecord {
  return { seed: normalizeSeed(seed), label, algorithm: 'explorer-generate/1' };
}

/**
 * Derive an independent sub-seed for one domain/class from a master
 * seed, so adding cases to one domain never reshuffles another.
 */
export function deriveSeed(seed: number, label: string): number {
  let z = (seed ^ hashString(label)) >>> 0;
  // splitmix32 finaliser
  z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
  return (z ^ (z >>> 15)) >>> 0;
}

/** Deterministic PRNG stream. One instance per generated list. */
export class SeededRng {
  private state: number;

  constructor(seed: number | string | undefined) {
    this.state = normalizeSeed(seed);
  }

  /** Next float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [min, max], both inclusive. */
  int(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new RangeError(`invalid int range ${min}..${max}`);
    }
    return min + Math.floor(this.next() * (max - min + 1));
  }

  bool(): boolean {
    return this.next() < 0.5;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new RangeError('cannot pick from an empty list');
    return items[this.int(0, items.length - 1)] as T;
  }

  /** Shuffled copy; the input is never mutated. */
  shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
    }
    return copy;
  }

  /** String of `length` code points drawn from `alphabet`. */
  string(length: number, alphabet: string): string {
    const chars = [...alphabet];
    let out = '';
    for (let i = 0; i < length; i++) out += this.pick(chars);
    return out;
  }

  /** `length` deterministic bytes. */
  bytes(length: number): number[] {
    return Array.from({ length }, () => this.int(0, 255));
  }

  /** Lowercase hex string of `length` characters (e.g. a fake git sha). */
  hex(length: number): string {
    return this.string(length, '0123456789abcdef');
  }
}

/** Stable JSON: object keys sorted recursively, so fingerprints are order-free. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

/** Fingerprint of a generated case list: same seed + inputs, same hash. */
export function fingerprint(value: unknown): string {
  // Streaming FNV-1a over the stable traversal: no giant intermediate
  // string for five-figure case lists.
  let hash = 0x811c9dc5;
  const feed = (text: string) => {
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  };
  const walk = (v: unknown): void => {
    if (v === null || typeof v !== 'object') {
      feed(JSON.stringify(v) ?? 'null');
      return;
    }
    if (Array.isArray(v)) {
      feed('[');
      for (const item of v) walk(item);
      feed(']');
      return;
    }
    feed('{');
    for (const key of Object.keys(v).sort()) {
      const entry = (v as Record<string, unknown>)[key];
      if (entry === undefined) continue;
      feed(JSON.stringify(key));
      walk(entry);
    }
    feed('}');
  };
  walk(value);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Sample a fast-check arbitrary deterministically. fast-check v5
 * sampling is async; the seed is the recorded explorer seed, so the
 * sampled list replays exactly.
 */
export async function sampleWithFastCheck<T>(
  arbitrary: fc.Arbitrary<T>,
  seed: number | string | undefined,
  numRuns: number,
): Promise<T[]> {
  if (!Number.isInteger(numRuns) || numRuns < 0) {
    throw new RangeError(`numRuns must be a non-negative integer, got ${numRuns}`);
  }
  return fc.sample(arbitrary, { seed: normalizeSeed(seed), numRuns });
}

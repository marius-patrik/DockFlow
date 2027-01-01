/**
 * Shared types for explorer data generation (issue #1735, unit 3/4).
 *
 * Every generated case is a plain serialisable descriptor. The explorer
 * core executes descriptors against a disposable sandbox; generation
 * itself never touches the filesystem, git, or the network, so a case
 * list can be fingerprinted, diffed, and replayed from its seed alone.
 */

/** How a case value is expected to be treated by the surface under test. */
export type Expectation = 'valid' | 'boundary' | 'invalid';

/** Recorded seed: everything needed to replay a generated case list. */
export interface SeedRecord {
  /** Normalised unsigned 32-bit seed actually used. */
  seed: number;
  /** Caller-supplied label the seed was derived under, if any. */
  label: string;
  /** Generation algorithm version; bump when output for a seed changes. */
  algorithm: 'explorer-generate/1';
}

/** One generated case in any domain (text, settings, files, git, …). */
export interface GeneratedCase<T> {
  /** Deterministic id: `<domain>:<classId>:<index>`. */
  id: string;
  domain: string;
  /** Equivalence class this case represents. */
  classId: string;
  /** Index within its domain list; part of the replay key. */
  index: number;
  /** Seed the whole list was generated from. */
  seed: number;
  expectation: Expectation;
  value: T;
}

/** An equivalence class a generator promises to cover. */
export interface EquivalenceClass {
  id: string;
  description: string;
}

/** Parseable replay key for one case: `seed=<n>;domain=<d>;index=<i>`. */
export function formatReplay(seed: number, domain: string, index: number): string {
  return `seed=${seed};domain=${domain};index=${index}`;
}

export function parseReplay(replay: string): { seed: number; domain: string; index: number } {
  const parts = new Map(
    replay.split(';').map((part) => {
      const eq = part.indexOf('=');
      return [part.slice(0, eq), part.slice(eq + 1)] as const;
    }),
  );
  const seed = Number(parts.get('seed'));
  const domain = parts.get('domain') ?? '';
  const index = Number(parts.get('index'));
  if (!Number.isInteger(seed) || !domain || !Number.isInteger(index) || index < 0) {
    throw new Error(`invalid explorer replay key: ${replay}`);
  }
  return { seed, domain, index };
}

/** Counts per equivalence class, for frontier/coverage accounting. */
export function countByClass<T>(cases: readonly GeneratedCase<T>[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const generated of cases) {
    counts[generated.classId] = (counts[generated.classId] ?? 0) + 1;
  }
  return counts;
}

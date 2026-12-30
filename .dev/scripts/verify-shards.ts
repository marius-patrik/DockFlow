/**
 * Verify section/shard map (CI efficiency, 2026-12-28).
 *
 * `.dev/scripts/verify.ts` runs every section locally. In CI the sections
 * are partitioned across parallel shard jobs plus the four named
 * required-check jobs (Typecheck/Lint/Format/Dead code), which run
 * the identical package scripts verify runs for the `code` and
 * `dead-code` sections. The smoke suite is the one check outside
 * the sections in CI: the build shard builds, and the separate
 * smoke-container job runs the smokes inside the app image. The CI
 * `Verify` aggregator job needs every shard, named job and the
 * smoke-container job, so green Verify means the same union of
 * checks as a full local `bun run verify -- --require-headless`.
 *
 * Invariant (unit-tested): every section appears in exactly one CI
 * shard or in NAMED_JOB_SECTIONS — never both, never neither. Adding
 * a verify section means adding it here in the same change.
 */

export const VERIFY_SECTIONS = [
  'docs',
  'code',
  'tests',
  'static',
  'dead-code',
  'build',
  'headless',
] as const;

export type VerifySection = (typeof VERIFY_SECTIONS)[number];

/** CI shard jobs: shard name -> sections it runs via --shard=<name>. */
export const VERIFY_SHARDS: Record<string, readonly VerifySection[]> = {
  // Dependency-free gates only (no bun install in the docs job):
  // docs presence, parity counts, quality zero gates,
  // docs drift, secret scan, merge artefacts.
  // This is also the whole gate for docs-only changes.
  docs: ['docs'],
  static: ['static'],
  tests: ['tests'],
  build: ['build'],
  headless: ['headless'],
};

/**
 * Sections CI runs as their own named required-check jobs instead of
 * inside a shard, so they are not executed twice per run:
 * `code` = Format + Lint + Typecheck jobs, `dead-code` = Dead code.
 */
export const NAMED_JOB_SECTIONS: readonly VerifySection[] = ['code', 'dead-code'];

/**
 * Resolve a --shard value to its sections. No shard (local default)
 * means every section, in verify.ts order. Unknown shard -> null.
 */
export function sectionsForShard(shard: string | null): Set<VerifySection> | null {
  if (shard === null || shard === 'all') return new Set(VERIFY_SECTIONS);
  const sections = VERIFY_SHARDS[shard];
  return sections ? new Set(sections) : null;
}

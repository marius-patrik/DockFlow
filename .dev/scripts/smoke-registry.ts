/**
 * The smoke suite's one membership definition (#1730).
 *
 * Membership is derived, never hand-listed: every
 * `.dev/scripts/*-smoke.ts` file is a smoke, so adding a file joins
 * the suite with no list to update anywhere. The only hand-written
 * part is per-smoke metadata for the smokes that differ from the
 * default — a delta over the derived base, keyed by file name:
 *
 * - `lane`: which runner owns the smoke. `smoke` (default) runs in
 *   a full local verify on the host and, in CI, exactly once inside
 *   the app image (smoke-container job). `headless` runs in
 *   verify's headless section, where the browser tooling lives.
 *   `manual` runs only when an operator invokes it by hand.
 * - `needs`: external tooling/environment beyond the lane's own
 *   provision that the smoke requires (empty by default).
 * - `timeoutMs`: per-smoke runner timeout (default 300_000).
 *
 * An override key naming a file the glob does not match declares
 * that file a member too — that is how a manual drill whose name
 * deliberately stays outside the glob (backup-drill) is registered
 * instead of excluded by naming trick. An override naming a file
 * that does not exist is a stale definition and throws: a renamed
 * smoke must fail loudly, never silently leave the suite.
 *
 * Consumers derive their list from here and restate nothing:
 * verify (host `smoke` lane + headless lane), preflight
 * (test-weakening gate over every member, manual included), and
 * the smoke-container runner (the `smoke` lane inside the image).
 */
import { existsSync, globSync } from 'node:fs';
import path from 'node:path';

export type SmokeLane = 'smoke' | 'headless' | 'manual';

export interface SmokeEntry {
  /** File name, e.g. `client-smoke.ts`. */
  name: string;
  /** Repo-relative path, e.g. `.dev/scripts/client-smoke.ts`. */
  path: string;
  lane: SmokeLane;
  needs: readonly string[];
  timeoutMs: number;
}

interface SmokeOverride {
  lane?: SmokeLane;
  needs?: readonly string[];
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 300_000;

const OVERRIDES: Readonly<Record<string, SmokeOverride>> = {
  // Drives the signed-in app in a real browser (playwright-core +
  // dev server): belongs to verify's headless section, which
  // installs that tooling in CI. Globbing it into the smoke lane
  // made that job fail with playwright not found.
  'client-smoke.ts': {
    lane: 'headless',
    needs: ['browser', 'dev-server'],
    // 892-button tour: 848-882s on a quiet runner, hit the old
    // 1200s cap under parallel CI load (run 53196092127, CAD panel
    // alone 465s). Cap is a hang guard, not a budget; blockers and
    // exercised asserts are unchanged.
    timeoutMs: 1_800_000,
  },
  // Needs a matched PostgreSQL toolchain (initdb, pg_ctl, pg_dump,
  // pg_restore) that smoke hosts may not have; hosts without client
  // tools must fail this drill loudly when invoked, not skip it
  // silently inside an automated lane.
  'backup-drill.ts': {
    lane: 'manual',
    needs: ['postgres-toolchain'],
  },
};

/** Every smoke in the suite, derived from the glob plus overrides,
 * sorted by path. `root` defaults to this checkout's repo root. */
export function smokeRegistry(root: string = path.resolve(import.meta.dir, '../..')): SmokeEntry[] {
  const names = new Set(
    globSync('.dev/scripts/*-smoke.ts', { cwd: root }).map((p) => path.basename(p)),
  );
  for (const name of Object.keys(OVERRIDES)) {
    if (!existsSync(path.join(root, '.dev/scripts', name)))
      throw new Error(
        `smoke-registry: override for ${name} but .dev/scripts/${name} does not exist — ` +
          'update the override in smoke-registry.ts in the same change as the rename/removal',
      );
    names.add(name);
  }
  return [...names].sort().map((name) => {
    const override = OVERRIDES[name] ?? {};
    return {
      name,
      path: `.dev/scripts/${name}`,
      lane: override.lane ?? 'smoke',
      needs: override.needs ?? [],
      timeoutMs: override.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    };
  });
}

/** The smokes one runner lane owns, in registry (path) order. */
export function smokesInLane(lane: SmokeLane, root?: string): SmokeEntry[] {
  return smokeRegistry(root).filter((entry) => entry.lane === lane);
}

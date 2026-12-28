/**
 * Per-profile plan + aggregate for the headless geometry probe
 * (STYLING-ENGINE §Y: geometry assertions across all profiles).
 * Pure: the browser loop lives in geometry-probe-headless.ts.
 */
import { VISUAL_PROFILE_IDS } from './visual-regression';

export interface ProfileProbeResult {
  profileId: string;
  pass: number;
  warn: number;
  fail: number;
  info: number;
  measurements: number;
}

/**
 * Profiles to probe: every built-in profile by default, or the single
 * `--profile <id>` named on the command line. Unknown ids throw with
 * the known list, so a typo never silently probes nothing.
 */
export function profileProbePlan(argv: string[]): string[] {
  const flag = argv.indexOf('--profile');
  if (flag === -1) return [...VISUAL_PROFILE_IDS];
  const profileId = argv[flag + 1];
  if (!profileId || !(VISUAL_PROFILE_IDS as readonly string[]).includes(profileId)) {
    throw new Error(
      `geometry-probe: unknown profile ${profileId ?? '(missing)'}; known: ${VISUAL_PROFILE_IDS.join(', ')}`,
    );
  }
  return [profileId];
}

/** Aggregate counts across profiles; ok only when every profile measured and none failed. */
export function summariseProfileProbes(results: ProfileProbeResult[]): {
  pass: number;
  warn: number;
  fail: number;
  info: number;
  measurements: number;
  ok: boolean;
} {
  const total = { pass: 0, warn: 0, fail: 0, info: 0, measurements: 0 };
  for (const result of results) {
    total.pass += result.pass;
    total.warn += result.warn;
    total.fail += result.fail;
    total.info += result.info;
    total.measurements += result.measurements;
  }
  return {
    ...total,
    ok: results.length > 0 && results.every((r) => r.measurements > 0 && r.fail === 0),
  };
}

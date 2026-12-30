/**
 * Headless geometry assertions per profile (STYLING-ENGINE §Y): for
 * every built-in profile (seeded signed-out, same mechanism as
 * .dev/scripts/visual-regression.ts) plus the signed-in default shell,
 * collect live shell rects the same way the edit-mode overlay does,
 * run the shared probe engine, and fail on any `fail` measurement —
 * junction spacing equal to the token, dock offset = the
 * `general.pinnedDockOffset` setting, rail pitch = button + surface
 * gap, min target. A profile that produces no shell junction or
 * main-card inset measurement, or a floating dock / rail without its
 * offset/pitch measurement, fails too: silence is not a pass. A seeded pass waits for the
 * applied-profile stamp naming its profile before measuring (and
 * throws on timeout), so a profile still rendering the pre-load
 * default look is never measured as that profile. One screenshot per
 * profile lands in the screenshot dir as evidence.
 *
 * Usage: bun .dev/scripts/geometry-probe-headless.ts [DOCKFLOW_URL]
 *        [--profile <id>]... [--screenshot-dir <dir>] [--no-signed-in]
 */
import type { ProbeMeasurement } from '../../packages/lib/src/geometry-probe/probe-types';
import type { ProbeSummary } from '../../packages/lib/src/geometry-probe/summarise-measurements';
import { main } from './geometry-probe-headless-main';
import { VISUAL_PROFILE_IDS } from './visual-regression';

/** Every built-in profile, pinned to the resourcepacks by unit test. */
export const GEOMETRY_PROFILE_IDS = VISUAL_PROFILE_IDS;

/** Densities asserted on the default profile beyond its comfortable pass. */
export const GEOMETRY_DENSITIES = ['compact', 'spacious'] as const;

export interface GeometryArgs {
  url: string;
  profiles: string[];
  screenshotDir: string;
  signedIn: boolean;
}

export interface GeometryProfileResult {
  profileId: string;
  measurements: ProbeMeasurement[];
  summary: ProbeSummary;
  /** Assertion failures beyond the engine's own `fail` measurements. */
  problems: string[];
  ok: boolean;
}

// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
export type Page = any;

if (import.meta.main) await main();

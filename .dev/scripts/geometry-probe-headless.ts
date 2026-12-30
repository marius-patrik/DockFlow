import type { ProbeMeasurement } from '../../packages/client/src/lib/geometry-probe/probe-types';
import type { ProbeSummary } from '../../packages/client/src/lib/geometry-probe/summarise-measurements';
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

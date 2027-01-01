import {
  planScreenshots as plan,
  SCREENSHOT_SURFACES,
  type ScreenshotPlan,
} from './pr-screenshots';

/**
 * Pure planning entry: by default every surface already has its
 * canonical screenshot; the workflow passes the ids actually
 * present under `.dev/screenshots` so missing surfaces are
 * always planned and the set completes itself.
 */
export function planScreenshots(
  files: string[],
  existingCanonicalIds: string[] = SCREENSHOT_SURFACES.map((surface) => surface.id),
): ScreenshotPlan {
  return plan(files, existingCanonicalIds);
}

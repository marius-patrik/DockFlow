import type { Page } from './geometry-probe-headless';

/**
 * A seeded profile renders the default look until its lazy layer
 * documents load and applySettings re-resolves; networkidle plus the
 * stability reads can settle on that wrong profile silently
 * (same failure visual-regression's capture gate closes). Wait for
 * the applied stamp naming the seeded profile, and fail the pass
 * plainly if it never lands.
 */
export async function waitForSeededProfileApplied(
  page: Page,
  passId: string,
  profileId: string,
  timeoutMs = 60_000,
): Promise<void> {
  try {
    await page.waitForFunction(
      (expected: string) =>
        document.documentElement.dataset.activeProfile === expected &&
        document.documentElement.dataset.profileApplied === 'true',
      profileId,
      { timeout: timeoutMs },
    );
  } catch {
    const stamp = await page
      .evaluate(() => ({
        activeProfile: document.documentElement.dataset.activeProfile ?? null,
        profileApplied: document.documentElement.dataset.profileApplied ?? null,
      }))
      .catch(() => ({ activeProfile: null, profileApplied: null }));
    throw new Error(
      `geometry-probe ${passId}: seeded profile ${profileId} not applied within ${Math.round(timeoutMs / 1000)}s (data-active-profile=${stamp.activeProfile ?? 'unset'}, data-profile-applied=${stamp.profileApplied ?? 'unset'}); refusing to measure the wrong profile`,
    );
  }
}

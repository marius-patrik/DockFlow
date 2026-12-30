/**
 * First-use tour seeding for headless capture/e2e: a fresh browser
 * profile has seen no coach marks, so the tour card overlays the
 * centre of every screenshot and panel probe (observed obscuring PR
 * screenshots). Capture runs seed every mark as seen before the app
 * loads; the tour itself is captured only when a change touches the
 * coach-mark surfaces (pr-screenshots plan `keepTour`) or a run opts
 * in with DOCKFLOW_KEEP_TOUR=1.
 *
 * The seen ids go under the anonymous account-scoped mirror key
 * (`<base>:anonymous`, see readScopedMirror): that is the key the
 * anonymous first load reads, and the first signed-in read adopts it
 * into the account's key. Seeding the bare legacy key instead left
 * the anonymous read empty, so the tour overlaid every panel probe
 * after sign-in (dev-red headless, 2026-12-30).
 */
import {
  COACH_MARK_IDS,
  COACH_MARK_STORAGE_KEY,
} from '../../packages/client/src/lib/coach-marks/coach-mark-registry';

/** localStorage entries that mark the whole tour as seen. */
export function coachMarkSeedEntries(): [string, string][] {
  return [[`${COACH_MARK_STORAGE_KEY}:anonymous`, JSON.stringify(COACH_MARK_IDS)]];
}

interface InitScriptPage {
  addInitScript: (
    fn: (entries: [string, string][]) => void,
    entries: [string, string][],
  ) => Promise<unknown>;
}

/** Seed the tour as seen on every navigation of this page. */
export async function seedCoachMarksSeen(page: InitScriptPage): Promise<void> {
  await page.addInitScript((entries) => {
    for (const [key, value] of entries) localStorage.setItem(key, value);
  }, coachMarkSeedEntries());
}

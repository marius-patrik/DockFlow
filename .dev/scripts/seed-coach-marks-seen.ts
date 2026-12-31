import type { InitScriptPage } from './coach-mark-seed';
import { coachMarkSeedEntries } from './coach-mark-seed-entries';

/** Seed the tour as seen on every navigation of this page. */
export async function seedCoachMarksSeen(page: InitScriptPage): Promise<void> {
  await page.addInitScript((entries) => {
    for (const [key, value] of entries) localStorage.setItem(key, value);
  }, coachMarkSeedEntries());
}

import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';

/**
 * Stable per-install seed for staged-rollout cohorts (TODO row 69):
 * minted once, persisted in localStorage, never sent anywhere — it
 * only decides locally whether this install is in the current cohort.
 */
const SEED_KEY = 'dockflow-install-seed';

interface SeedStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function installSeed(
  storage: SeedStorage = localStorage,
  mint: () => string = () => crypto.randomUUID(),
): string {
  try {
    const existing = storage.getItem(SEED_KEY);
    if (existing) return existing;
    const seed = mint();
    storage.setItem(SEED_KEY, seed);
    return seed;
  } catch (error) {
    reportCaughtError('persist install seed', error);
    return 'unseeded';
  }
}

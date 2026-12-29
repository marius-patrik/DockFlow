/**
 * Update rollback path (TODO row 69, UX §22): before a signed update
 * installs, the version being left is recorded locally; after the
 * restart the app offers a one-click route back to that exact
 * previous signed release for a bounded window. The record never
 * leaves the install.
 */
export interface UpdateRollbackRecord {
  /** Version running before the update installed. */
  fromVersion: string;
  /** Version the update installed. */
  toVersion: string;
  /** Epoch ms when the install started. */
  recordedAt: number;
  /** Launches that have shown the rollback offer. */
  offers: number;
}

export const ROLLBACK_RECORD_KEY = 'dockflow-update-rollback';

/** The offer stays available for two weeks after the update. */
export const ROLLBACK_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

/** …and is shown on at most three launches, never nagging forever. */
export const ROLLBACK_MAX_OFFERS = 3;

export interface RollbackStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

import {
  COACH_MARK_IDS,
  COACH_MARK_STORAGE_KEY,
} from '../../packages/client/src/lib/coach-marks/coach-mark-registry';

/** localStorage entries that mark the whole tour as seen. */
export function coachMarkSeedEntries(): [string, string][] {
  return [[`${COACH_MARK_STORAGE_KEY}:anonymous`, JSON.stringify(COACH_MARK_IDS)]];
}

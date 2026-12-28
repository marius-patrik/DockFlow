import { canonicalJson } from '@/lib/save-queue/canonical-json';
import { loadLayoutHistory } from './load-layout-history';
import { pushLayoutHistory } from './push-layout-history';
import { saveLayoutHistory } from './save-layout-history';

let lastRecordedJson: string | null = null;

/** Record one saved arrangement into the persisted ring. */
export function recordLayoutHistory(blob: unknown, now = Date.now()): void {
  const blobJson = canonicalJson(blob);
  if (blobJson === lastRecordedJson) return;
  lastRecordedJson = blobJson;
  const history = loadLayoutHistory();
  const next = pushLayoutHistory(history, blobJson, now);
  if (next !== history) saveLayoutHistory(next);
}

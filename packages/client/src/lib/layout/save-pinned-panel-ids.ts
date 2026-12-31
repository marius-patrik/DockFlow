import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { PINNED_PANEL_IDS_KEY } from './core';
import { loadPinnedPanelIds } from './load-pinned-panel-ids';

export function savePinnedPanelIds() {
  try {
    writeScopedMirror(PINNED_PANEL_IDS_KEY, JSON.stringify([...loadPinnedPanelIds()]));
  } catch (error) {
    reportCaughtError('save pinned panel ids', error);
  }
}

import { STORAGE_KEY } from '@dockflow/lib/panel-ux/query-history-storage';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import type { ChecklistState } from './SetupChecklist';

export function loadState(): ChecklistState {
  try {
    const raw = readScopedMirror(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ChecklistState>;
      return {
        done: Array.isArray(parsed.done) ? parsed.done.filter((id) => typeof id === 'string') : [],
        dismissed: parsed.dismissed === true,
      };
    }
  } catch {
    // Corrupt storage resets to a fresh checklist.
  }
  return { done: [], dismissed: false };
}

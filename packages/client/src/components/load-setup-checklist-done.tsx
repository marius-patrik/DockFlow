import { loadState } from './SetupChecklist-load-state';

/** Visited checklist step ids, for the setup-status badge count. */
export function loadSetupChecklistDone(): string[] {
  return loadState().done;
}

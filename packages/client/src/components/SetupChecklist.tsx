export const STORAGE_KEY = 'dockflow.setup-checklist.v1';

export const SETUP_CHECKLIST_CHANGED_EVENT = 'dockflow:setup-checklist-changed';

export interface ChecklistState {
  done: string[];
  dismissed: boolean;
}

import { useAppStore } from '@/store/app-store';
import { runToolbarAction } from './run-toolbar-action';

/** Run a registered action of the active panel by id (keybindings). */
export function runActiveToolbarAction(actionId: string): boolean {
  return runToolbarAction(useAppStore.getState().activePanelId, actionId);
}

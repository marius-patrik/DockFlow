import { pathFromPanelId } from '@/lib/layout/path-from-panel-id';
import { pushClosedFile } from '@/lib/push-closed-file';
import { useAppStore } from '@/store/app-store';

/** Record an editor tab on the recently-closed stack (Ctrl+Shift+T)
 * before it closes. Preview replacement bypasses this on purpose:
 * auto-closed previews are not user closes. */
export function recordClosedEditor(panel: { id: string } | undefined) {
  if (!panel) return;
  const path = pathFromPanelId(panel.id);
  if (!path) return;
  const store = useAppStore.getState();
  store.setClosedFiles(pushClosedFile(store.closedFiles, path));
}

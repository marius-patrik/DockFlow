import { popClosedFile } from '@/lib/pop-closed-file';
import { useAppStore } from '@/store/app-store';
import { openFileInEditor } from './open-file-in-editor';

/** Reopen the most recently closed editor (Ctrl+Shift+T), as a
 * permanent tab. No-op when the stack is empty/all open. */
export function reopenClosedEditor() {
  const store = useAppStore.getState();
  const { path, rest } = popClosedFile(store.closedFiles, new Set(store.openFiles));
  store.setClosedFiles(rest);
  if (path) openFileInEditor(path, { permanent: true });
}

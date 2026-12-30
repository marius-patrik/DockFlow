import { DOCUMENT_APP_MODE_KEY } from '@dockflow/plugin-document/functions/document';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { PANEL_IDS, type PanelId } from '@/lib/layout/panel-registry';
import { pathFromPanelId } from '@/lib/layout/path-from-panel-id';
import { openFileInEditor } from './open-file-in-editor';
import { openPanel } from './open-panel';

export function openPanelByWindowId(id: string) {
  const path = pathFromPanelId(id);
  if (path) openFileInEditor(path, { permanent: true });
  else if (id === 'editor') {
    try {
      writeScopedMirror(DOCUMENT_APP_MODE_KEY, 'code');
    } catch {
      // ignore
    }
    openPanel('document');
  } else if ((PANEL_IDS as readonly string[]).includes(id)) openPanel(id as PanelId);
}

import { PANEL_IDS, type PanelId } from '@/lib/layout/panel-registry';
import { pathFromPanelId } from '@/lib/layout/path-from-panel-id';
import { openFileInEditor } from './open-file-in-editor';
import { openPanel } from './open-panel';

export function openPanelByWindowId(id: string) {
  const path = pathFromPanelId(id);
  if (path) openFileInEditor(path, { permanent: true });
  else if (id === 'editor') openPanel('code');
  else if ((PANEL_IDS as readonly string[]).includes(id)) openPanel(id as PanelId);
}

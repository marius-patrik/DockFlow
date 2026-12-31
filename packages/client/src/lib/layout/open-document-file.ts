import {
  DOCUMENT_FILE_COMPONENT,
  documentPanelId,
} from '@dockflow/plugin-document/functions/document';
import { EDITOR_FILE_TAB } from '@/lib/layout/panel-registry';
import { openTargetGroup } from './open-target-group';
import { withinGroup } from './panels-within-group';
import { revealPanel } from './reveal-panel';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Open (or focus) the Document tab for a file. */
export function openDocumentFile(path: string) {
  if (!api) return;
  const id = documentPanelId(path);
  const existing = api.getPanel(id) ?? api.getPanel(`pdf:${path}`);
  if (existing) {
    revealPanel(existing);
    syncStore();
    return;
  }
  const target = openTargetGroup();
  api.addPanel({
    id,
    component: DOCUMENT_FILE_COMPONENT,
    tabComponent: EDITOR_FILE_TAB,
    title: path.split('/').pop() ?? path,
    params: { path },
    ...(target ? { position: withinGroup(target) } : {}),
  });
  syncStore();
}

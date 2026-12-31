import { decidePreviewOpen } from '@/lib/decide-preview-open';
import { getSettingsValues } from '@/lib/get-settings-values';
import { editorPanelId } from '@/lib/layout/editor-panel-id';
import { EDITOR_FILE_COMPONENT, EDITOR_FILE_TAB } from '@/lib/layout/panel-registry';
import { useAppStore } from '@/store/app-store';
import { openTargetGroup } from './open-target-group';
import { withinGroup } from './panels-within-group';
import { revealPanel } from './reveal-panel';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Open (or focus) the editor tab for a file. With `editor.previewTabs`
 * on (VS Code profile data), a non-permanent open reuses the single
 * preview slot: the previous clean preview tab closes and this file
 * shows italic until double-click / edit / Keep Open. */
export function openFileInEditor(path: string, options?: { permanent?: boolean }) {
  if (!api) return;
  const id = editorPanelId(path);
  const existing = api.getPanel(id);
  const store = useAppStore.getState();
  const decision = decidePreviewOpen({
    enabled: getSettingsValues()['editor.previewTabs'] === true,
    permanent: options?.permanent === true,
    currentPreview: store.previewFile,
    path,
    previewDirty: store.previewFile ? Boolean(store.dirtyFiles[store.previewFile]) : false,
    alreadyOpen: Boolean(existing),
  });
  store.setPreviewFile(decision.preview);
  if (decision.closePreview) {
    api.getPanel(editorPanelId(decision.closePreview))?.api.close();
  }
  if (existing) {
    existing.api.setTitle(path.split('/').pop() ?? path);
    revealPanel(existing);
    syncStore();
    return;
  }
  const target = openTargetGroup();
  api.addPanel({
    id,
    component: EDITOR_FILE_COMPONENT,
    tabComponent: EDITOR_FILE_TAB,
    title: path.split('/').pop() ?? path,
    params: { path },
    ...(target ? { position: withinGroup(target) } : {}),
  });
  syncStore();
}

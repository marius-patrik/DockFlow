import { resolveEditorActionsLocation } from '@dockflow/plugin-preferences/functions/resolve-editor-actions-location';
import { useActiveToolbarContributions } from '@/lib/use-active-toolbar-contributions';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';
import { ToolbarRow } from './GlobalToolbar-toolbar-row';

export function GlobalToolbar({
  region,
}: {
  region: 'titlebar' | 'toolbar' | 'statusbar' | 'sidebar';
}) {
  const actionsLocation = resolveEditorActionsLocation(
    useSetting('workbench.editor.editorActionsLocation'),
  );
  const contributions = useActiveToolbarContributions();
  const activePanelId = useAppStore((state) => state.activePanelId);
  if (actionsLocation === 'hidden') return null;
  return <ToolbarRow contributions={contributions} region={region} helpPanelId={activePanelId} />;
}

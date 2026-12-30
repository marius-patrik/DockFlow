import {
  type EditorGroupFocusTarget,
  editorGroupFocusIndex,
} from '@dockflow/plugin-code/functions/editor-group-focus';
import { areaOfGroup } from './area-of-group';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Focus an editor group by 1-based number or 'last': activate its
 * active panel. Edge groups (secondary panel/sidebar) are not editor
 * groups. A numbered group that does not exist leaves focus unchanged. */
export function focusEditorGroup(target: EditorGroupFocusTarget): boolean {
  if (!api) return false;
  const groups = api.groups.filter((entry) => !areaOfGroup(entry) && entry.activePanel);
  const group = groups[editorGroupFocusIndex(groups.length, target)];
  if (!group?.activePanel) return false;
  group.activePanel.api.setActive();
  syncStore();
  return true;
}

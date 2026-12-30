import { fileTreeActionsState } from '@dockflow/plugin-explorer/components/FileTreeShared';

/** Actions of the mounted full Files tree, for toolbar contributions. */
export function getFileTreeActions() {
  return fileTreeActionsState.current;
}

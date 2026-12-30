import { type FileTreeActions, fileTreeActionsState } from '@dockflow/plugin-explorer/components/FileTreeShared';

export function setFileTreeActions(actions: FileTreeActions | null) {
  fileTreeActionsState.current = actions;
}

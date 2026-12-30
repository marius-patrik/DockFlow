import { type FileTreeActions, fileTreeActionsState } from './FileTreeShared';

export function setFileTreeActions(actions: FileTreeActions | null) {
  fileTreeActionsState.current = actions;
}

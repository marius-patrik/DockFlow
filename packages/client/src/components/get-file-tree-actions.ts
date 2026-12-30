import { fileTreeActionsState } from './FileTreeShared';

/** Actions of the mounted full Files tree, for toolbar contributions. */
export function getFileTreeActions() {
  return fileTreeActionsState.current;
}

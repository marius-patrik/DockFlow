import { editorOpenerState } from './editor-opener-state';

export function registerEditorOpener(
  opener: ((path: string, options?: { permanent?: boolean }) => void) | null,
) {
  editorOpenerState.current = opener;
}

import { editorOpenerState } from './app-store';

export function registerEditorOpener(
  opener: ((path: string, options?: { permanent?: boolean }) => void) | null,
) {
  editorOpenerState.current = opener;
}

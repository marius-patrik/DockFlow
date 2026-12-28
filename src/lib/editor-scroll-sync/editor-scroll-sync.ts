import { createEditorScrollSync } from './create-editor-scroll-sync';

/** The one split-editor scroll-sync hub every editor panel shares. */
export const editorScrollSync = createEditorScrollSync();

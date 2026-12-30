import { createEditorScrollSync } from '@dockflow/plugin-code/functions/editor-scroll-sync/create-editor-scroll-sync';

/** The one split-editor scroll-sync hub every editor panel shares. */
export const editorScrollSync = createEditorScrollSync();

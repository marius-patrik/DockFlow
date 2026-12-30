import { registerEditorOpener } from '@/store/register-editor-opener';
import { globalSlot } from './core';
import { installHoverFocus } from './install-hover-focus';
import { openFileInEditor } from './open-file-in-editor';
import { api, setApi } from './set-api';
import { syncStore } from './sync-store';

/** Re-assert wiring after HMR module reloads (api/opener may have reset). */
export function ensureLayoutWiring() {
  if (!api && globalSlot.__dockflowApi) setApi(globalSlot.__dockflowApi);
  if (api) {
    registerEditorOpener((path, options) => openFileInEditor(path, options));
    installHoverFocus();
    syncStore();
  }
}

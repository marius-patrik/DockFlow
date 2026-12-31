import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { SHORTCUT_TEMPLATES_KEY, type ShortcutTemplateStore } from './keyboard-shortcuts';

export function saveShortcutTemplateStore(store: ShortcutTemplateStore): void {
  try {
    writeScopedMirror(SHORTCUT_TEMPLATES_KEY, JSON.stringify(store));
  } catch {
    // Storage full/blocked: assignments stay in memory for the session.
  }
}

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { SHORTCUT_TEMPLATES_KEY, type ShortcutTemplateStore } from './keyboard-shortcuts';
import { normalizeShortcutTemplateStore } from './normalize-shortcut-template-store';

export function loadShortcutTemplateStore(): ShortcutTemplateStore {
  try {
    return normalizeShortcutTemplateStore(
      JSON.parse(readScopedMirror(SHORTCUT_TEMPLATES_KEY) ?? 'null'),
    );
  } catch {
    return normalizeShortcutTemplateStore(null);
  }
}

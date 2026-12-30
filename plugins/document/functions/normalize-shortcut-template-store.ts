import { DEFAULT_TEMPLATE, type ShortcutTemplateStore } from './keyboard-shortcuts';
import { normalizeShortcutOverrides } from './normalize-shortcut-overrides';

export function normalizeShortcutTemplateStore(raw: unknown): ShortcutTemplateStore {
  const store: ShortcutTemplateStore = { active: DEFAULT_TEMPLATE, templates: {} };
  if (!raw || typeof raw !== 'object') return store;
  const record = raw as Record<string, unknown>;
  if (record.templates && typeof record.templates === 'object') {
    for (const [name, value] of Object.entries(record.templates as Record<string, unknown>)) {
      const trimmed = name.trim().slice(0, 60);
      if (trimmed && trimmed !== DEFAULT_TEMPLATE) {
        store.templates[trimmed] = normalizeShortcutOverrides(value);
      }
    }
  }
  if (typeof record.active === 'string' && store.templates[record.active]) {
    store.active = record.active;
  }
  return store;
}

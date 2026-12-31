import { DEFAULT_TEMPLATE, type ShortcutOverrides } from './keyboard-shortcuts';
import { loadShortcutTemplateStore } from './load-shortcut-template-store';
import { normalizeShortcutOverrides } from './normalize-shortcut-overrides';

/** Settings overrides with the active template layer merged over them. */
export function mergedShortcutOverrides(settingsOverrides: ShortcutOverrides): ShortcutOverrides {
  const store = loadShortcutTemplateStore();
  const template = store.active === DEFAULT_TEMPLATE ? {} : (store.templates[store.active] ?? {});
  return { ...normalizeShortcutOverrides(settingsOverrides), ...template };
}

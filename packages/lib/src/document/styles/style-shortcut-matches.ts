import {
  SHORTCUT_RE,
  type StyleShortcutEvent,
} from '@dockflow/lib/document/styles/style-shortcut-types';

/** Does a keyboard event match a style shortcut like `Mod-Alt-5`? */
export function styleShortcutMatches(shortcut: string | null, event: StyleShortcutEvent): boolean {
  if (!shortcut || !SHORTCUT_RE.test(shortcut)) return false;
  const parts = shortcut.split('-');
  const key = parts[parts.length - 1]!.toLowerCase();
  const mods = new Set(parts.slice(0, -1));
  const mod = event.ctrlKey || event.metaKey;
  if (mods.has('Mod') || mods.has('Ctrl') || mods.has('Cmd') || mods.has('Meta')) {
    if (!mod) return false;
  } else if (mod) return false;
  if (mods.has('Alt') !== event.altKey) return false;
  if (mods.has('Shift') !== event.shiftKey) return false;
  return event.key.toLowerCase() === key;
}

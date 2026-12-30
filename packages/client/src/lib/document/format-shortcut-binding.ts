import type { ShortcutPlatform } from './keyboard-shortcut-catalogue';
import { KEY_LABELS } from './keyboard-shortcuts';

/** Human label: `mod+shift+w` → `Ctrl+Shift+W` / `⇧⌘W`. */
export function formatShortcutBinding(binding: string, platform: ShortcutPlatform): string {
  if (!binding) return '';
  if (binding === 'alt') return platform === 'macos' ? '⌥' : 'Alt';
  const parts = binding.split('+').map((part) => {
    if (platform === 'macos') {
      if (part === 'mod') return '⌘';
      if (part === 'alt') return '⌥';
      if (part === 'shift') return '⇧';
    } else {
      if (part === 'mod') return 'Ctrl';
      if (part === 'alt') return 'Alt';
      if (part === 'shift') return 'Shift';
    }
    return KEY_LABELS[part] ?? part.toUpperCase();
  });
  return platform === 'macos' ? parts.join('') : parts.join('+');
}

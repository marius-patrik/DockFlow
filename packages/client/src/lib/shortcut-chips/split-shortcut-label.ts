const MAC_MODIFIERS = new Set(['⌘', '⇧', '⌥', '⌃']);

/**
 * Split a human shortcut label into chord strokes of individual keys:
 * `Ctrl+Shift+Z` -> [[Ctrl, Shift, Z]], `⇧⌘Z` -> [[⇧, ⌘, Z]],
 * `Ctrl+K Ctrl+S` -> [[Ctrl, K], [Ctrl, S]].
 */
export function splitShortcutLabel(label: string): string[][] {
  return label
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((stroke) => {
      if (stroke.includes('+')) return stroke.split('+').filter(Boolean);
      const keys: string[] = [];
      let rest = stroke;
      while (rest.length > 1 && MAC_MODIFIERS.has(rest[0] ?? '')) {
        keys.push(rest[0] ?? '');
        rest = rest.slice(1);
      }
      if (rest) keys.push(rest);
      return keys;
    })
    .filter((stroke) => stroke.length > 0);
}

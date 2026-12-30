/** Binding string for a keyboard event, or null for modifier-only presses. */
export function bindingFromEvent(event: KeyboardEvent): string | null {
  const key = event.key.toLowerCase();
  if (['meta', 'control', 'shift', 'alt'].includes(key)) return null;
  const parts: string[] = [];
  if (event.metaKey || event.ctrlKey) parts.push('mod');
  if (event.altKey) parts.push('alt');
  if (event.shiftKey) parts.push('shift');
  // Letters/digits come from the physical key (`event.code`): with
  // Alt/Option held, `event.key` is a composed character (macOS
  // Option+Shift+L → 'Ò'), which would never match a binding.
  const physical = /^Key([A-Z])$/.test(event.code)
    ? event.code.slice(3).toLowerCase()
    : /^Digit([0-9])$/.test(event.code)
      ? event.code.slice(5)
      : null;
  // `?` is Shift+/ on most layouts; normalise so `shift+/` (the cheat
  // sheet) matches the physical key the user pressed.
  parts.push(physical ?? (key === ' ' ? 'space' : key === '?' ? '/' : key));
  return parts.join('+');
}

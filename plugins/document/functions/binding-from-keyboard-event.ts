import { CODE_KEYS, type ShortcutKeyEvent } from './keyboard-shortcuts';
import { normalizeBinding } from './normalize-binding';

/** DOM keydown shape → canonical binding (layout-independent). */
export function bindingFromKeyboardEvent(event: ShortcutKeyEvent): string | null {
  const code = event.code ?? '';
  let key: string | null = null;
  if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
  else if (/^Digit[0-9]$/.test(code)) key = code.slice(5);
  else if (/^F[0-9]{1,2}$/.test(code)) key = code;
  else if (CODE_KEYS[code]) key = CODE_KEYS[code];
  else if (event.key && event.key.length === 1) key = event.key.toUpperCase();
  if (!key) return null;
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  parts.push(key);
  return normalizeBinding(parts.join('+'));
}

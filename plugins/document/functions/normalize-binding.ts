import { MODIFIER_ALIASES } from '@dockflow/plugin-3d/functions/input/input-catalogue';
import { DISPLAY_MODIFIER_ORDER } from './keyboard-shortcuts';

/** Canonical binding: modifiers Ctrl, Alt, Shift in order, key last. */
export function normalizeBinding(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const parts = raw
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const modifiers = new Set<string>();
  let key: string | null = null;
  for (const part of parts) {
    const modifier = MODIFIER_ALIASES[part.toLowerCase()];
    if (modifier) modifiers.add(modifier);
    else if (key === null) key = part.length === 1 ? part.toUpperCase() : part;
    else return null;
  }
  if (key === null) {
    // Bare Alt is the ribbon-keytips binding; other bare modifiers
    // are not assignable.
    return modifiers.size === 1 && modifiers.has('Alt') ? 'Alt' : null;
  }
  const ordered = DISPLAY_MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier));
  return [...ordered, key].join('+');
}

import { KEY_ALIASES, MODIFIER_ALIASES, MODIFIER_ORDER } from './input-catalogue';

/** Normalise a chord string: modifier order Ctrl/Alt/Shift/Cmd,
 * canonical key names, single letters upper-cased. Returns '' for
 * junk (empty, modifier-only, over-long). */
export function normalizeChord(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const parts = raw
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0 || parts.length > 5) return '';
  const modifiers = new Set<string>();
  let key = '';
  for (const part of parts) {
    const modifier = MODIFIER_ALIASES[part.toLowerCase()];
    if (modifier) {
      modifiers.add(modifier);
      continue;
    }
    if (key) return '';
    const alias = KEY_ALIASES[part.toLowerCase()];
    if (alias) key = alias;
    else if (/^numpad.?$/i.test(part)) key = `Numpad${part.slice(6)}`;
    else if (/^f\d{1,2}$/i.test(part)) key = part.toUpperCase();
    else if (part.length === 1) key = part.toUpperCase();
    else if (/^[a-z][a-z0-9]*$/i.test(part) && part.length <= 12)
      key = (part[0] ?? '').toUpperCase() + part.slice(1);
    else return '';
  }
  if (!key) return '';
  const ordered = MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier));
  return [...ordered, key].join('+');
}

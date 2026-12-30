import { KEY_ALIASES, MODIFIER_ORDER } from '@dockflow/plugin-3d/functions/input/input-catalogue';

/** Canonical binding (`Ctrl+Shift+W` → `mod+shift+w`), or null if invalid. */
export function normalizeShortcutBinding(input: string): string | null {
  const raw = input.trim().toLowerCase();
  if (!raw) return null;
  if (raw === 'alt') return 'alt';
  const parts = raw.split('+').map((part) => KEY_ALIASES[part.trim()] ?? part.trim());
  if (parts.some((part) => !part)) return null;
  const keys: string[] = [];
  const modifiers = new Set<string>();
  for (const part of parts) {
    if ((MODIFIER_ORDER as readonly string[]).includes(part)) modifiers.add(part);
    else keys.push(part);
  }
  if (keys.length !== 1) return null;
  const key = keys[0] ?? '';
  if (
    !/^(f\d{1,2}|[a-z0-9]|arrow(left|right|up|down)|home|end|pageup|pagedown|enter|escape|space|tab|delete|backspace|insert|=|-|>|<|\[|\]|,|\.|\/|'|`|;)$/.test(
      key,
    )
  ) {
    return null;
  }
  return [...MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier)), key].join('+');
}

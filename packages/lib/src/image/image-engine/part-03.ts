import { clamp } from '@dockflow/lib/image/image-engine/part-01';
import {
  fold,
  SHORTCUT_CATALOGUE,
  type ShortcutBinding,
} from '@dockflow/lib/image/image-engine/part-02';

/** Number-key opacity/flow: 1–9 = 10–90%, 0 = 100%; two quick digits
 * give an exact percent (Photoshop behaviour). */
export function numberKeyPercent(digits: string): number | null {
  if (!/^\d{1,2}$/.test(digits)) return null;
  if (digits.length === 1) return digits === '0' ? 100 : Number(digits) * 10;
  return clamp(Number(digits), 0, 100);
}

export const BLEND_MODE_ORDER = [
  'normal',
  'dissolve',
  'darken',
  'multiply',
  'color-burn',
  'linear-burn',
  'darker-color',
  'lighten',
  'screen',
  'color-dodge',
  'linear-dodge',
  'lighter-color',
  'overlay',
  'soft-light',
  'hard-light',
  'vivid-light',
  'linear-light',
  'pin-light',
  'hard-mix',
  'difference',
  'exclusion',
  'subtract',
  'divide',
  'hue',
  'saturation',
  'color',
  'luminosity',
] as const;

export function cycleBlendMode(current: string, direction: 1 | -1): string {
  const index = BLEND_MODE_ORDER.indexOf(current as (typeof BLEND_MODE_ORDER)[number]);
  const from = index === -1 ? 0 : index;
  return (
    BLEND_MODE_ORDER[(from + direction + BLEND_MODE_ORDER.length) % BLEND_MODE_ORDER.length] ?? ''
  );
}

/** Alt+Shift+letter direct blend modes (Photoshop letters). */
export const BLEND_MODE_LETTERS: Record<string, string> = {
  N: 'normal',
  I: 'dissolve',
  K: 'darken',
  M: 'multiply',
  B: 'color-burn',
  A: 'linear-burn',
  G: 'lighten',
  S: 'screen',
  D: 'color-dodge',
  W: 'linear-dodge',
  O: 'overlay',
  F: 'soft-light',
  H: 'hard-light',
  V: 'vivid-light',
  J: 'linear-light',
  Z: 'pin-light',
  L: 'hard-mix',
  E: 'difference',
  X: 'exclusion',
  U: 'hue',
  T: 'saturation',
  C: 'color',
  Y: 'luminosity',
};

export function blendModeForLetter(letter: string): string | null {
  return BLEND_MODE_LETTERS[letter.toUpperCase()] ?? null;
}

/** Shell bindings the Image defaults must not steal; conflicts are
 * resolved by the shell winning outside the panel and the panel
 * binding applying only while the Image panel is focused. */
export const SHELL_BINDINGS = [
  'Ctrl+K',
  'Ctrl+P',
  'Ctrl+S',
  'Ctrl+W',
  'Ctrl+T',
  'Ctrl+Tab',
  'Ctrl+Shift+P',
  'Ctrl+`',
  'Ctrl+B',
  'Ctrl+J',
  'Ctrl+,',
  'Ctrl+/',
  'Ctrl+F',
  'Ctrl+H',
  'Ctrl+R',
  'Ctrl+Z',
  'Ctrl+Shift+Z',
  'Ctrl+A',
  'Ctrl+C',
  'Ctrl+V',
  'Ctrl+X',
  'Tab',
  'F',
];

export function shortcutConflicts(
  catalogue: ShortcutBinding[] = SHORTCUT_CATALOGUE,
  shellBindings: string[] = SHELL_BINDINGS,
) {
  const shell = new Set(shellBindings.map((k) => k.toLowerCase()));
  const seen = new Map<string, string[]>();
  for (const binding of catalogue) {
    const key = binding.keys.toLowerCase();
    seen.set(key, [...(seen.get(key) ?? []), binding.command]);
  }
  return {
    shellConflicts: catalogue
      .filter((b) => shell.has(b.keys.toLowerCase()))
      .map((b) => ({
        command: b.command,
        keys: b.keys,
        resolution:
          'Panel-scoped: applies while the Image panel is focused; shell binding wins elsewhere.',
      })),
    duplicateKeys: [...seen.entries()]
      .filter(([, commands]) => commands.length > 1)
      .map(([keys, commands]) => ({ keys, commands })),
  };
}

export function searchShortcuts(query: string, catalogue: ShortcutBinding[] = SHORTCUT_CATALOGUE) {
  const q = fold(query.trim());
  if (!q) return catalogue;
  return catalogue.filter(
    (b) =>
      fold(b.label).includes(q) ||
      fold(b.group).includes(q) ||
      b.command.includes(q) ||
      fold(b.keys).includes(q),
  );
}

/** Validate a user shortcut set against the catalogue (rebinding). */
export function validateShortcutSet(overrides: Record<string, string>) {
  const known = new Set(SHORTCUT_CATALOGUE.map((b) => b.command));
  const errors: string[] = [];
  const byKeys = new Map<string, string>();
  for (const [command, keys] of Object.entries(overrides)) {
    if (!known.has(command)) errors.push(`Unknown command: ${command}`);
    if (!keys.trim()) errors.push(`Empty binding for ${command}`);
    const clash = byKeys.get(keys.toLowerCase());
    if (clash && clash !== command) errors.push(`"${keys}" bound to both ${clash} and ${command}`);
    byKeys.set(keys.toLowerCase(), command);
  }
  return { ok: errors.length === 0, errors, count: Object.keys(overrides).length };
}

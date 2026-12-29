const MODIFIERS: Record<string, string> = {
  ctrl: 'mod',
  control: 'mod',
  cmd: 'mod',
  command: 'mod',
  meta: 'mod',
  win: 'mod',
  windows: 'mod',
  mod: 'mod',
  alt: 'alt',
  option: 'alt',
  shift: 'shift',
};

const KEY_NAMES = new Map<string, string>([
  ['esc', 'escape'],
  ['return', 'enter'],
  ['del', 'delete'],
  ['ins', 'insert'],
  ['pgup', 'pageup'],
  ['pgdn', 'pagedown'],
  ['up', 'arrowup'],
  ['down', 'arrowdown'],
  ['left', 'arrowleft'],
  ['right', 'arrowright'],
  ['oem_1', ';'],
  ['oem_2', '/'],
  ['oem_3', '`'],
  ['oem_4', '['],
  ['oem_5', '\\'],
  ['oem_6', ']'],
  ['oem_7', "'"],
  ['oem_comma', ','],
  ['oem_period', '.'],
  ['oem_minus', '-'],
  ['oem_plus', '='],
  ['numpad0', '0'],
  ['numpad1', '1'],
  ['numpad2', '2'],
  ['numpad3', '3'],
  ['numpad4', '4'],
  ['numpad5', '5'],
  ['numpad6', '6'],
  ['numpad7', '7'],
  ['numpad8', '8'],
  ['numpad9', '9'],
  ['numpad_multiply', '*'],
  ['numpad_add', '+'],
  ['numpad_subtract', '-'],
  ['numpad_decimal', '.'],
  ['numpad_divide', '/'],
]);

function normalizeStroke(rawStroke: string): string | null {
  const stroke = rawStroke.trim().toLowerCase();
  // The `+` key itself (numpad add, or Shift+=) is written as a
  // trailing `++`: `ctrl++`, chord stroke `ctrl+k ctrl++`, bare `+`.
  // Export emits exactly that form, so it must parse back.
  if (stroke === '+') return '+';
  let body = stroke;
  let plusKey = false;
  if (stroke.endsWith('++')) {
    body = stroke.slice(0, -2);
    if (!body) return null;
    plusKey = true;
  }
  const parts = body.split('+').map((part) => part.trim());
  if (parts.length === 0 || parts.some((part) => !part)) return null;
  const modifiers = new Set<string>();
  let key = '';
  for (const part of parts) {
    const modifier = MODIFIERS[part];
    if (modifier) {
      modifiers.add(modifier);
    } else if (key) {
      return null;
    } else {
      key = KEY_NAMES.get(part) ?? part;
    }
  }
  if (plusKey) {
    if (key) return null;
    key = '+';
  }
  if (!key) return null;
  const ordered = ['mod', 'alt', 'shift'].filter((modifier) => modifiers.has(modifier));
  return [...ordered, key].join('+');
}

/**
 * VS Code key string (`ctrl+shift+p`, chord `ctrl+k ctrl+s`) ->
 * Dockflow binding (`mod+shift+p`, `mod+k mod+s`), or null when the
 * key is malformed (empty, modifier-only, two non-modifier keys).
 */
export function normalizeVscodeKey(key: string): string | null {
  const strokes = key.trim().split(/\s+/).filter(Boolean);
  if (strokes.length === 0 || strokes.length > 2) return null;
  const normalized = strokes.map(normalizeStroke);
  if (normalized.some((stroke) => stroke === null)) return null;
  return normalized.join(' ');
}

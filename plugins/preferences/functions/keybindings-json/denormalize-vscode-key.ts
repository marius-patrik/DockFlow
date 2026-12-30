const KEY_NAMES: Record<string, string> = {
  escape: 'escape',
  arrowup: 'up',
  arrowdown: 'down',
  arrowleft: 'left',
  arrowright: 'right',
};

/**
 * Dockflow binding -> VS Code key string. `mod` exports as `cmd` on
 * macOS and `ctrl` elsewhere, matching how VS Code keybindings.json
 * is platform-specific. A `+` key passes through as the trailing
 * empty segment (`mod++` -> `ctrl++`), which normalize parses back.
 */
export function denormalizeVscodeKey(binding: string, isMac: boolean): string {
  return binding
    .split(' ')
    .map((stroke) =>
      stroke
        .split('+')
        .map((part) => {
          if (part === 'mod') return isMac ? 'cmd' : 'ctrl';
          return KEY_NAMES[part] ?? part;
        })
        .join('+'),
    )
    .join(' ');
}

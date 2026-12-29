import { describe, expect, test } from 'bun:test';
import { isLightHex } from '../../../packages/client/src/lib/theme-import/is-light-hex';
import { parseItermColors } from '../../../packages/client/src/lib/theme-import/parse-iterm-colors';
import { parseWindowsTerminalScheme } from '../../../packages/client/src/lib/theme-import/parse-windows-terminal-scheme';
import { parseWindowsTheme } from '../../../packages/client/src/lib/theme-import/parse-windows-theme';
import { parseZedTheme } from '../../../packages/client/src/lib/theme-import/parse-zed-theme';
import { rgbToHex } from '../../../packages/client/src/lib/theme-import/rgb-to-hex';
import { THEME_VARIABLES } from '../../../packages/client/src/lib/theme-registry';
import { profileFromFiles } from '../../../packages/client/src/lib/theme-stack';

const REGISTERED = new Set(THEME_VARIABLES.map((entry) => entry.name));

function expectRegistered(vars: Record<string, string>) {
  for (const name of Object.keys(vars)) expect(REGISTERED.has(name)).toBe(true);
}

const WINDOWS_THEME = `[Theme]
DisplayName=Midnight

[Control Panel\\Colors]
Background=16 16 24
Window=24 24 32
WindowText=240 240 245
Hilight=0 120 215
HilightText=255 255 255
ActiveTitle=32 32 40
TitleText=255 255 255
Menu=28 28 36
MenuText=230 230 235
ButtonFace=45 45 55
ButtonText=240 240 245
GrayText=140 140 150
Scrollbar=40 40 48

[VisualStyles]
ColorizationColor=0xC40078D4
`;

const WT_SCHEME = {
  name: 'Campbell',
  background: '#0C0C0C',
  foreground: '#CCCCCC',
  cursorColor: '#FFFFFF',
  selectionBackground: '#FFFFFF',
  black: '#0C0C0C',
  red: '#C50F1F',
  green: '#13A10E',
  yellow: '#C19C00',
  blue: '#0037DA',
  purple: '#881798',
  cyan: '#3A96DD',
  white: '#CCCCCC',
  brightBlack: '#767676',
  brightRed: '#E74856',
  brightGreen: '#16C60C',
  brightYellow: '#F9F1A5',
  brightBlue: '#3B78FF',
  brightPurple: '#B4009E',
  brightCyan: '#61D6D6',
  brightWhite: '#F2F2F2',
};

function itermColour(r: number, g: number, b: number): string {
  return `<dict><key>Red Component</key><real>${r}</real><key>Green Component</key><real>${g}</real><key>Blue Component</key><real>${b}</real></dict>`;
}

const ITERM = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
${Array.from({ length: 16 }, (_, i) => `<key>Ansi ${i} Color</key>${itermColour(i / 16, 0.2, 0.4)}`).join('\n')}
<key>Background Color</key>${itermColour(0.05, 0.05, 0.08)}
<key>Foreground Color</key>${itermColour(0.9, 0.9, 0.9)}
<key>Cursor Color</key>${itermColour(1, 0.5, 0)}
<key>Selection Color</key>${itermColour(0.2, 0.3, 0.6)}
<key>Selected Text Color</key>${itermColour(1, 1, 1)}
<key>Link Color</key>${itermColour(0, 0.5, 1)}
</dict></plist>`;

const ZED_THEME = {
  name: 'One',
  author: 'Zed Industries',
  themes: [
    {
      name: 'One Light',
      appearance: 'light',
      style: { 'editor.background': '#fafafaff', text: '#383a41ff' },
    },
    {
      name: 'One Dark',
      appearance: 'dark',
      style: {
        background: '#3b414dff',
        'panel.background': '#2f343eff',
        'editor.background': '#282c33ff',
        'editor.foreground': '#acb2beff',
        text: '#c8ccd4ff',
        'text.muted': '#838994ff',
        'text.accent': '#74ade8ff',
        'title_bar.background': '#3b414dff',
        'status_bar.background': '#3b414dff',
        'tab.active_background': '#282c33ff',
        'tab.inactive_background': '#2f343eff',
        'terminal.background': '#282c33ff',
        'terminal.ansi.red': '#d07277ff',
        'terminal.ansi.bright_blue': '#385378ff',
        error: '#d07277ff',
        syntax: { keyword: { color: '#b477cfff' }, string: { color: '#a1c181ff' } },
      },
    },
  ],
};

describe('theme file import (§X)', () => {
  test('Windows .theme INI maps classic colours + colorization accent', () => {
    const theme = parseWindowsTheme(WINDOWS_THEME);
    expect(theme?.name).toBe('Midnight');
    expect(theme?.light).toBe(false);
    expect(theme?.vars['--background']).toBe('#181820');
    expect(theme?.vars['--foreground']).toBe('#f0f0f5');
    expect(theme?.vars['--primary']).toBe('#0078d4');
    expect(theme?.vars['--titlebar-background']).toBe('#202028');
    expectRegistered(theme?.vars ?? {});
  });

  test('Windows .theme light surface + junk refusal', () => {
    const light = parseWindowsTheme(WINDOWS_THEME.replace('Window=24 24 32', 'Window=255 255 255'));
    expect(light?.light).toBe(true);
    expect(parseWindowsTheme('[Theme]\nDisplayName=X')).toBeNull();
    expect(parseWindowsTheme('not a theme')).toBeNull();
  });

  test('Windows Terminal scheme maps ANSI + shell surfaces', () => {
    const theme = parseWindowsTerminalScheme(WT_SCHEME);
    expect(theme?.name).toBe('Campbell');
    expect(theme?.light).toBe(false);
    expect(theme?.vars['--terminal-background']).toBe('#0c0c0c');
    expect(theme?.vars['--terminal-magenta']).toBe('#881798');
    expect(theme?.vars['--terminal-bright-white']).toBe('#f2f2f2');
    expect(theme?.vars['--background']).toBe('#0c0c0c');
    expect(theme?.vars['--primary']).toBe('#0037da');
    expectRegistered(theme?.vars ?? {});
    expect(parseWindowsTerminalScheme({ name: 'x', background: '#000000' })).toBeNull();
    expect(parseWindowsTerminalScheme(null)).toBeNull();
  });

  test('iTerm2 plist maps components, name from filename stem', () => {
    const theme = parseItermColors(ITERM, 'Solarized Dark');
    expect(theme?.name).toBe('Solarized Dark');
    expect(theme?.light).toBe(false);
    expect(theme?.vars['--terminal-cursor']).toBe('#ff8000');
    expect(theme?.vars['--background']).toBe('#0d0d14');
    expect(theme?.vars['--sidebar-accent-foreground']).toBe('#ffffff');
    expectRegistered(theme?.vars ?? {});
    expect(parseItermColors('<plist></plist>')).toBeNull();
  });

  test('Zed theme family maps chrome, syntax and ANSI; dark variant wins', () => {
    const theme = parseZedTheme(ZED_THEME);
    expect(theme?.name).toBe('One Dark');
    expect(theme?.light).toBe(false);
    expect(theme?.vars['--editor-background']).toBe('#282c33');
    expect(theme?.vars['--sidebar']).toBe('#2f343e');
    expect(theme?.vars['--titlebar-background']).toBe('#3b414d');
    expect(theme?.vars['--primary']).toBe('#74ade8');
    expect(theme?.vars['--editor-keyword']).toBe('#b477cf');
    expect(theme?.vars['--terminal-red']).toBe('#d07277');
    expect(theme?.vars['--terminal-bright-blue']).toBe('#385378');
    expectRegistered(theme?.vars ?? {});
    expect(parseZedTheme({ themes: [] })).toBeNull();
    expect(parseZedTheme({ name: 'x' })).toBeNull();
    expect(parseZedTheme(null)).toBeNull();
  });

  test('profileFromFiles recognises all four by content', () => {
    const windows = profileFromFiles({ 'midnight.theme': WINDOWS_THEME });
    expect(windows?.manifest.id).toBe('midnight');
    expect(windows?.layers.color?.settings['appearance.theme']).toBe('dark');

    const terminal = profileFromFiles({ 'scheme.json': JSON.stringify(WT_SCHEME) });
    expect(terminal?.manifest.label).toBe('Campbell');

    const iterm = profileFromFiles({ 'Solarized Dark.itermcolors': ITERM });
    expect(iterm?.manifest.label).toBe('Solarized Dark');
    const vars = iterm?.layers.color?.settings['appearance.themeVars'] as {
      dark: Record<string, string>;
    };
    expect(vars.dark['--terminal-red']).toBe('#103366');

    const zed = profileFromFiles({ 'one.json': JSON.stringify(ZED_THEME) });
    expect(zed?.manifest.label).toBe('One Dark');
    expect(zed?.layers.color?.settings['appearance.theme']).toBe('dark');

    expect(profileFromFiles({ 'x.txt': 'hello' })).toBeNull();
  });
});

describe('theme import hardening', () => {
  test('iTerm2 link colour lands in registered link vars', () => {
    const theme = parseItermColors(ITERM, 'Linked');
    expect(theme?.vars['--link-color']).toBe('#0080ff');
    expect(theme?.vars['--editor-link']).toBe('#0080ff');
    expectRegistered(theme?.vars ?? {});
  });

  test('iTerm2 integer components parse like reals', () => {
    const theme = parseItermColors(ITERM.replace('<real>1</real>', '<integer>1</integer>'));
    expect(theme?.vars['--terminal-cursor']).toBe('#ff8000');
  });

  test('Windows Terminal schemes array / settings document import', () => {
    const fromSettings = profileFromFiles({
      'settings.json': JSON.stringify({ schemes: [{ name: 'bad' }, WT_SCHEME] }),
    });
    expect(fromSettings?.manifest.label).toBe('Campbell');
    const fromArray = profileFromFiles({ 'schemes.json': JSON.stringify([WT_SCHEME]) });
    expect(fromArray?.manifest.label).toBe('Campbell');
  });

  test('colour helpers refuse junk instead of emitting invalid hex', () => {
    expect(rgbToHex(Number.NaN, 300, -5, 2)).toBe('#00ff00');
    expect(rgbToHex(0, 0, 0, Number.NaN)).toBe('#000000');
    expect(isLightHex('#ffffff')).toBe(true);
    expect(isLightHex('#ffffffjunk')).toBe(false);
    expect(isLightHex('#fff')).toBe(false);
  });
});

import type { ImportedTheme } from './imported-theme';
import { isLightHex } from './is-light-hex';
import { rgbToHex } from './rgb-to-hex';

/** Classic `[Control Panel\Colors]` name → Dockflow vars it paints. */
const COLOUR_MAP: Record<string, string[]> = {
  window: ['--background', '--card', '--popover', '--editor-background'],
  windowtext: ['--foreground', '--card-foreground', '--popover-foreground', '--editor-foreground'],
  background: ['--shell-background', '--sidebar'],
  hilight: ['--primary', '--sidebar-primary', '--ring', '--editor-selection'],
  hilighttext: ['--primary-foreground', '--sidebar-primary-foreground'],
  activetitle: ['--titlebar-background'],
  titletext: ['--titlebar-foreground'],
  inactivetitle: ['--statusbar-background'],
  inactivetitletext: ['--statusbar-foreground'],
  menu: ['--sidebar', '--tab-background'],
  menutext: ['--sidebar-foreground', '--tab-foreground'],
  menuhilight: ['--sidebar-accent', '--accent'],
  buttonface: ['--secondary', '--muted'],
  buttontext: ['--secondary-foreground'],
  graytext: ['--muted-foreground'],
  scrollbar: ['--scrollbar-track'],
  appworkspace: ['--main-background'],
  infowindow: ['--popover'],
  infotext: ['--popover-foreground'],
};

function parseIni(text: string): Map<string, Map<string, string>> {
  const sections = new Map<string, Map<string, string>>();
  let current: Map<string, string> | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';')) continue;
    const section = /^\[(.+)]$/.exec(line);
    if (section) {
      const name = (section[1] ?? '').trim().toLowerCase();
      current = sections.get(name) ?? new Map();
      sections.set(name, current);
      continue;
    }
    const eq = line.indexOf('=');
    if (current && eq > 0) {
      current.set(line.slice(0, eq).trim().toLowerCase(), line.slice(eq + 1).trim());
    }
  }
  return sections;
}

function parseTriple(value: string | undefined): string | null {
  if (!value) return null;
  const parts = value
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return null;
  return rgbToHex(parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0);
}

/**
 * Windows `.theme` file (INI) → imported theme. Colour values are
 * `R G B` triples; `ColorizationColor` is `0xAARRGGBB` and wins as
 * the accent when present.
 */
export function parseWindowsTheme(text: string): ImportedTheme | null {
  if (!/\[control panel\\colors]/i.test(text)) return null;
  const sections = parseIni(text);
  const colours = sections.get('control panel\\colors');
  if (!colours) return null;
  const vars: Record<string, string> = {};
  for (const [name, targets] of Object.entries(COLOUR_MAP)) {
    const hex = parseTriple(colours.get(name));
    if (hex) for (const target of targets) vars[target] = hex;
  }
  const colorization = sections.get('visualstyles')?.get('colorizationcolor');
  const argb = colorization ? /^0x([0-9a-f]{8})$/i.exec(colorization.trim()) : null;
  if (argb) {
    const value = Number.parseInt(argb[1] ?? '', 16);
    const accent = rgbToHex((value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff);
    vars['--primary'] = accent;
    vars['--sidebar-primary'] = accent;
    vars['--ring'] = accent;
  }
  if (!vars['--background'] || !vars['--foreground']) return null;
  const displayName = sections
    .get('theme')
    ?.get('displayname')
    ?.replace(/^@.*,-?\d+$/, '');
  return {
    name: displayName || 'Imported Windows theme',
    description: 'Imported Windows .theme file.',
    light: isLightHex(vars['--background']),
    vars,
  };
}

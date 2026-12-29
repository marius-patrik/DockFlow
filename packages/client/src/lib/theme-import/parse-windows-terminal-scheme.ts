import type { ImportedTheme } from './imported-theme';
import { isLightHex } from './is-light-hex';
import { terminalSchemeVars } from './terminal-scheme-vars';

const ANSI_KEYS = [
  'black',
  'red',
  'green',
  'yellow',
  'blue',
  'purple',
  'cyan',
  'white',
  'brightBlack',
  'brightRed',
  'brightGreen',
  'brightYellow',
  'brightBlue',
  'brightPurple',
  'brightCyan',
  'brightWhite',
] as const;

function hex(value: unknown): string | undefined {
  return typeof value === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(value.trim())
    ? value.trim().toLowerCase()
    : undefined;
}

/**
 * Windows Terminal colour scheme JSON (a `schemes[]` entry) →
 * imported theme. Recognised by shape: background + foreground +
 * at least half the ANSI colours.
 */
export function parseWindowsTerminalScheme(doc: unknown): ImportedTheme | null {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return null;
  const record = doc as Record<string, unknown>;
  const background = hex(record.background);
  const foreground = hex(record.foreground);
  const ansi = ANSI_KEYS.map((key) => hex(record[key]));
  if (!background || !foreground || ansi.filter(Boolean).length < 8) return null;
  const name = typeof record.name === 'string' && record.name ? record.name : 'Windows Terminal';
  return {
    name,
    description: 'Imported Windows Terminal colour scheme.',
    light: isLightHex(background),
    vars: terminalSchemeVars({
      background,
      foreground,
      cursor: hex(record.cursorColor),
      selection: hex(record.selectionBackground),
      ansi,
    }),
  };
}

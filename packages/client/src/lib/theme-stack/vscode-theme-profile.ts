import { isLightHex } from '@/lib/theme-import/is-light-hex';
import { VSCODE_COLOR_MAP } from '@/lib/vscode-color-map';
import { isRecord } from './is-record';
import type { ProfileFolder } from './part-01';

/** Convert a VS Code theme JSON document into a colour-only profile. */
export function vscodeThemeProfile(doc: Record<string, unknown>): ProfileFolder | null {
  if (!isRecord(doc.colors)) return null;
  const name = typeof doc.name === 'string' && doc.name ? doc.name : 'Imported VS Code theme';
  const id = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(doc.colors)) {
    const mapped = VSCODE_COLOR_MAP[key];
    // Only hex colours land in CSS vars; anything else in an imported
    // file (url(...), expressions, junk) is dropped, not injected.
    if (
      mapped &&
      typeof value === 'string' &&
      /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value.trim())
    ) {
      vars[mapped] = value.trim().toLowerCase();
    }
  }
  // `type` wins when present; themes without one classify by surface.
  const light =
    doc.type === 'light' || doc.type === 'hc-light'
      ? true
      : doc.type === 'dark' || doc.type === 'hc-dark'
        ? false
        : isLightHex(vars['--editor-background'] ?? vars['--background'] ?? '');
  if (Object.keys(vars).length === 0) return null;
  if (vars['--editor-background']) vars['--background'] ??= vars['--editor-background'];
  if (vars['--editor-foreground']) vars['--foreground'] ??= vars['--editor-foreground'];
  return {
    manifest: {
      id: id || 'vscode-import',
      label: name,
      description: 'Imported VS Code colour theme.',
      stack: ['color'],
    },
    layers: {
      color: {
        kind: 'color',
        label: `${name} colour`,
        settings: {
          'appearance.theme': light ? 'light' : 'dark',
          'appearance.themeVars': light ? { dark: {}, light: vars } : { dark: vars, light: {} },
        },
      },
    },
  };
}

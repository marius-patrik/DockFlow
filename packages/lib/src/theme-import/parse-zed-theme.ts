import type { ImportedTheme } from './imported-theme';
import { isLightHex } from './is-light-hex';

const MAP: Record<string, string[]> = {
  background: ['--shell-background'],
  'surface.background': ['--card', '--popover', '--muted'],
  'elevated_surface.background': ['--card', '--popover'],
  'panel.background': ['--sidebar', '--tab-background'],
  'editor.background': ['--background', '--main-background', '--editor-background'],
  'editor.foreground': ['--editor-foreground'],
  'editor.gutter.background': ['--editor-background'],
  'editor.active_line.background': ['--editor-line-highlight', '--accent', '--sidebar-accent'],
  'editor.line_number': ['--editor-line-number'],
  'editor.active_line_number': ['--editor-line-number-active'],
  'editor.wrap_guide': ['--editor-indent-guide'],
  text: [
    '--foreground',
    '--card-foreground',
    '--popover-foreground',
    '--main-foreground',
    '--shell-foreground',
    '--sidebar-foreground',
    '--titlebar-foreground',
    '--statusbar-foreground',
    '--tab-active-foreground',
  ],
  'text.muted': ['--muted-foreground', '--tab-foreground'],
  'text.accent': ['--primary', '--ring', '--sidebar-primary', '--highlight-color', '--info'],
  'icon.accent': ['--primary'],
  border: ['--input'],
  'border.variant': [
    '--border',
    '--sidebar-border',
    '--main-border',
    '--titlebar-border',
    '--statusbar-border',
    '--tab-border',
  ],
  'element.hover': ['--accent', '--sidebar-accent', '--tab-hover-background'],
  'element.selected': ['--selection', '--editor-selection', '--highlight-fill'],
  'element.active': ['--selection'],
  'title_bar.background': ['--titlebar-background'],
  'status_bar.background': ['--statusbar-background'],
  'tab_bar.background': ['--tab-background'],
  'tab.inactive_background': ['--tab-background'],
  'tab.active_background': ['--tab-active-background'],
  'toolbar.background': ['--editor-background'],
  'scrollbar_thumb.background': ['--scrollbar-thumb'],
  'terminal.background': ['--terminal-background'],
  'terminal.foreground': ['--terminal-foreground', '--terminal-cursor'],
  error: ['--destructive'],
  warning: ['--warning'],
  success: ['--success'],
  info: ['--info'],
  created: ['--success'],
  deleted: ['--destructive'],
  modified: ['--warning'],
};
const ANSI = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
const SYNTAX: Record<string, string> = {
  keyword: '--editor-keyword',
  string: '--editor-string',
  number: '--editor-number',
  boolean: '--editor-number',
  comment: '--editor-comment',
  function: '--editor-function',
  type: '--editor-type',
  constructor: '--editor-type',
  variable: '--editor-variable',
  property: '--editor-property',
  operator: '--editor-operator',
  tag: '--editor-tag',
  attribute: '--editor-attribute',
  constant: '--editor-constant',
  label: '--editor-label',
  punctuation: '--editor-punctuation',
  link_text: '--editor-link',
};
function hex(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const m = v
    .trim()
    .toLowerCase()
    .match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/);
  if (!m) return undefined;
  return m[2] && m[2] !== 'ff' ? `#${m[1]}${m[2]}` : `#${m[1]}`;
}
function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/**
 * Zed theme family JSON (`{name, author, themes:[{name, appearance,
 * style}]}`) → imported theme. The dark variant wins when both are
 * present (imported profiles carry one mode; the built-in Zed profile
 * carries One Dark + One Light together).
 */
export function parseZedTheme(doc: unknown): ImportedTheme | null {
  if (!isRecord(doc) || !Array.isArray(doc.themes)) return null;
  const variants = doc.themes.filter(isRecord).filter((t) => isRecord(t.style));
  if (!variants.length) return null;
  const variant = (variants.find((t) => t.appearance === 'dark') ?? variants[0])!;
  const style = variant.style as Record<string, unknown>;
  const vars: Record<string, string> = {};
  for (const [key, targets] of Object.entries(MAP)) {
    const value = hex(style[key]);
    if (value) for (const t of targets) vars[t] ??= value;
  }
  for (const name of ANSI) {
    const v = hex(style[`terminal.ansi.${name}`]);
    if (v) vars[`--terminal-${name}`] = v;
    const b = hex(style[`terminal.ansi.bright_${name}`]);
    if (b) vars[`--terminal-bright-${name}`] = b;
  }
  if (isRecord(style.syntax)) {
    for (const [key, target] of Object.entries(SYNTAX)) {
      const entry = style.syntax[key];
      const v = isRecord(entry) ? hex(entry.color) : undefined;
      if (v) vars[target] = v;
    }
  }
  if (!vars['--editor-background'] || Object.keys(vars).length < 8) return null;
  const family = typeof doc.name === 'string' && doc.name ? doc.name : 'Zed';
  const name = typeof variant.name === 'string' && variant.name ? variant.name : family;
  return {
    name,
    description: `Imported Zed theme (${family}).`,
    light: variant.appearance === 'light' || isLightHex(vars['--editor-background']),
    vars,
  };
}

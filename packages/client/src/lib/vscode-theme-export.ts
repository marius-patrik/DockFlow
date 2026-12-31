/**
 * VS Code colour-theme export (parity §17, PLAN row 50): resolved
 * Dockflow theme vars → a VS Code theme JSON document (`name`,
 * `type`, `colors`, `tokenColors`), the export half of "Import VS
 * Code theme JSON into Dockflow profile (existing) + export".
 * Import of `colors` already lives in `vscodeThemeProfile`
 * (theme-stack); `parseVscodeTokenColors` here is the matching
 * TextMate half, mapping `tokenColors` rules back onto the
 * `--editor-*` syntax vars Monaco paints from.
 *
 * Pure and fail-closed: only hex colours are emitted or accepted
 * (a `var(...)` chain, `oklch(...)` or junk value is named in
 * `skipped`/`invalid`, never injected into the document), and a
 * var or scope with no VS Code equivalent is named, never dropped
 * silently. Semantic token colours and wiring an export button
 * into Appearance remain.
 */

import type { VscodeThemeType } from '@dockflow/plugin-code/functions/vscode-theme-catalogue';
import { isLightHex } from './theme-import/is-light-hex';
import { VSCODE_COLOR_MAP } from './vscode-color-map';

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** Dockflow syntax var → the TextMate scope VS Code themes style. */
export const VSCODE_TOKEN_SCOPES: Record<string, { scope: string; fontStyle?: string }> = {
  '--editor-keyword': { scope: 'keyword' },
  '--editor-keyword-control': { scope: 'keyword.control' },
  '--editor-string': { scope: 'string' },
  '--editor-escape': { scope: 'constant.character.escape' },
  '--editor-number': { scope: 'constant.numeric' },
  '--editor-constant': { scope: 'constant' },
  '--editor-comment': { scope: 'comment', fontStyle: 'italic' },
  '--editor-type': { scope: 'entity.name.type' },
  '--editor-function': { scope: 'entity.name.function' },
  '--editor-variable': { scope: 'variable' },
  '--editor-parameter': { scope: 'variable.parameter' },
  '--editor-operator': { scope: 'keyword.operator' },
  '--editor-punctuation': { scope: 'punctuation' },
  '--editor-tag': { scope: 'entity.name.tag' },
  '--editor-attribute': { scope: 'entity.other.attribute-name' },
  '--editor-regexp': { scope: 'string.regexp' },
  '--editor-invalid': { scope: 'invalid' },
  '--editor-heading': { scope: 'markup.heading', fontStyle: 'bold' },
  '--editor-link': { scope: 'markup.underline.link' },
};

/** Common scopes real themes use for the same syntax vars. */
const SCOPE_ALIASES: Record<string, string> = {
  'storage.type': '--editor-keyword',
  'keyword.control.flow': '--editor-keyword-control',
  'entity.name.class': '--editor-type',
  'support.type': '--editor-type',
  'support.class': '--editor-type',
  'support.function': '--editor-function',
  'variable.other': '--editor-variable',
  'constant.language': '--editor-constant',
  'string.quoted': '--editor-string',
  'comment.line': '--editor-comment',
  'comment.block': '--editor-comment',
};

export interface VscodeTokenColorRule {
  scope: string;
  settings: { foreground: string; fontStyle?: string | undefined };
}

export interface VscodeThemeDocument {
  name: string;
  type: VscodeThemeType;
  colors: Record<string, string>;
  tokenColors?: VscodeTokenColorRule[] | undefined;
}

export interface VscodeThemeExport {
  document: VscodeThemeDocument;
  /** The theme JSON text (2-space indent, trailing newline). */
  text: string;
  /** VS Code colour keys emitted, sorted. */
  exportedColorKeys: string[];
  /** TextMate scopes emitted, in syntax-var order. */
  exportedTokenScopes: string[];
  /** Vars not emitted, each with the reason. */
  skipped: { var: string; reason: 'not-hex' | 'no-vscode-key' }[];
}

/** Dockflow var → every VS Code colour key that resolves through it. */
function colorKeysByVar(): Map<string, string[]> {
  const byVar = new Map<string, string[]>();
  for (const [key, themeVar] of Object.entries(VSCODE_COLOR_MAP)) {
    const keys = byVar.get(themeVar) ?? [];
    keys.push(key);
    byVar.set(themeVar, keys);
  }
  for (const keys of byVar.values()) keys.sort();
  return byVar;
}

export function exportVscodeTheme(input: {
  name?: string | undefined;
  type?: VscodeThemeType | undefined;
  vars: Record<string, string>;
}): VscodeThemeExport {
  const byVar = colorKeysByVar();
  const colors: Record<string, string> = {};
  const tokenColors: VscodeTokenColorRule[] = [];
  const skipped: VscodeThemeExport['skipped'] = [];
  for (const themeVar of Object.keys(input.vars).sort()) {
    const raw = input.vars[themeVar] ?? '';
    const value = raw.trim().toLowerCase();
    const token = VSCODE_TOKEN_SCOPES[themeVar];
    const keys = byVar.get(themeVar);
    if (!token && !keys) {
      skipped.push({ var: themeVar, reason: 'no-vscode-key' });
      continue;
    }
    if (!HEX.test(value)) {
      skipped.push({ var: themeVar, reason: 'not-hex' });
      continue;
    }
    if (token) {
      tokenColors.push({
        scope: token.scope,
        settings: token.fontStyle
          ? { foreground: value, fontStyle: token.fontStyle }
          : { foreground: value },
      });
    }
    for (const key of keys ?? []) colors[key] = value;
  }
  const sortedColors = Object.fromEntries(
    Object.entries(colors).sort(([a], [b]) => a.localeCompare(b)),
  );
  const surface = input.vars['--editor-background'] ?? input.vars['--background'] ?? '';
  const document: VscodeThemeDocument = {
    name: input.name?.trim() || 'Dockflow theme',
    type: input.type ?? (isLightHex(surface) ? 'light' : 'dark'),
    colors: sortedColors,
    ...(tokenColors.length > 0 ? { tokenColors } : {}),
  };
  return {
    document,
    text: `${JSON.stringify(document, null, 2)}\n`,
    exportedColorKeys: Object.keys(sortedColors),
    exportedTokenScopes: tokenColors.map((rule) => rule.scope),
    skipped,
  };
}

export interface VscodeTokenColorsParse {
  /** Syntax vars (`--editor-*`, plus editor fg/bg from a global rule). */
  vars: Record<string, string>;
  /** Scopes with no Dockflow syntax var — named, never dropped. */
  unmappedScopes: string[];
  /** Rules refused, each with the reason. */
  invalid: { scope: string; reason: 'not-hex' | 'no-foreground' | 'malformed-rule' }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Scope as written (string, comma string, or array) → scope list. */
function ruleScopes(scope: unknown): string[] {
  if (scope === undefined) return [];
  return (Array.isArray(scope) ? scope : [scope])
    .filter((entry): entry is string => typeof entry === 'string')
    .flatMap((entry) => entry.split(','))
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/** Global (scopeless) rule → editor foreground/background vars. */
function globalRuleVars(settings: Record<string, unknown>): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [field, themeVar] of [
    ['foreground', '--editor-foreground'],
    ['background', '--editor-background'],
  ] as const) {
    const value = settings[field];
    if (typeof value === 'string' && HEX.test(value.trim())) {
      vars[themeVar] = value.trim().toLowerCase();
    }
  }
  return vars;
}

/**
 * A VS Code theme document's `tokenColors` → Dockflow syntax vars.
 * Scope may be a string, a comma-separated string, or an array, as
 * real themes write all three; a rule with no scope is the global
 * editor foreground/background. Later rules override earlier ones,
 * matching VS Code. Only hex foregrounds land.
 */
export function parseVscodeTokenColors(doc: unknown): VscodeTokenColorsParse {
  const vars: Record<string, string> = {};
  const unmapped = new Set<string>();
  const invalid: VscodeTokenColorsParse['invalid'] = [];
  if (!isRecord(doc) || doc.tokenColors === undefined) {
    return { vars, unmappedScopes: [], invalid };
  }
  if (!Array.isArray(doc.tokenColors)) {
    return {
      vars,
      unmappedScopes: [],
      invalid: [{ scope: 'tokenColors', reason: 'malformed-rule' }],
    };
  }
  const varByScope = new Map<string, string>([
    ...Object.entries(VSCODE_TOKEN_SCOPES).map(
      ([themeVar, token]) => [token.scope, themeVar] as const,
    ),
    ...Object.entries(SCOPE_ALIASES),
  ]);
  for (const rule of doc.tokenColors) {
    if (!isRecord(rule) || !isRecord(rule.settings)) {
      invalid.push({ scope: '(rule)', reason: 'malformed-rule' });
      continue;
    }
    const scopes = ruleScopes(rule.scope);
    const label = scopes.join(', ') || '(global)';
    if (scopes.length === 0) {
      const global = globalRuleVars(rule.settings);
      if (Object.keys(global).length === 0) {
        invalid.push({ scope: label, reason: 'no-foreground' });
      }
      Object.assign(vars, global);
      continue;
    }
    const foreground = rule.settings.foreground;
    if (typeof foreground !== 'string' || foreground.trim() === '') {
      invalid.push({ scope: label, reason: 'no-foreground' });
      continue;
    }
    if (!HEX.test(foreground.trim())) {
      invalid.push({ scope: label, reason: 'not-hex' });
      continue;
    }
    for (const scope of scopes) {
      const themeVar = varByScope.get(scope);
      if (themeVar) vars[themeVar] = foreground.trim().toLowerCase();
      else unmapped.add(scope);
    }
  }
  return { vars, unmappedScopes: [...unmapped].sort(), invalid };
}

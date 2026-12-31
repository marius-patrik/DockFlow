/**
 * VS Code per-theme colour customisations (parity §17, PLAN row 50):
 * `workbench.colorCustomizations` and
 * `editor.tokenColorCustomizations`, including the theme-scoped form
 * VS Code documents —
 *
 *   "workbench.colorCustomizations": {
 *     "editor.foreground": "#cccccc",
 *     "[Default Dark Modern]": { "editor.background": "#101010" }
 *   }
 *
 * Global entries apply to every theme; a `"[Theme]"` block applies
 * only when that theme is active and wins over the global entry for
 * the same key. A scope matches the active theme by id
 * (`Default Dark Modern`, as in `workbench.colorTheme`) or by label
 * (`Dark Modern`), both of which VS Code accepts in the wild.
 * Scopes for other themes are reported in `ignoredScopes`, never
 * applied and never treated as errors.
 *
 * Pure and fail-closed, like the rest of the theme suite: only hex
 * colours land (a `var(...)`/`url(...)`/junk value is a named
 * issue, never injected into a CSS var), a colour key with no
 * Dockflow var is named `unmapped-color-key` and kept in the
 * resolved VS Code `colors` record but out of `vars`, and a
 * malformed scope key or non-object block is named, never guessed.
 * Wiring these resolvers into profile resolution / Settings import
 * remains; the global-only import half already lives in
 * `import-migrate/convert-color-customizations.ts`.
 */

import { VSCODE_COLOR_MAP } from './vscode-color-map';

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Normalised hex (`#AABBCC` → `#aabbcc`), or null when not hex.
 * Short forms expand (`#abc` → `#aabbcc`): Monaco crashes on
 * short hex token colours, so they never pass through as written.
 */
export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (!HEX_COLOR.test(trimmed)) return null;
  const digits = trimmed.slice(1);
  if (digits.length === 3 || digits.length === 4) {
    return `#${[...digits].map((digit) => digit + digit).join('')}`;
  }
  return trimmed;
}

/**
 * `"[Default Dark Modern]"` → `Default Dark Modern`; a plain key
 * returns null (it is a global entry, not a scope). A key that
 * opens a bracket without closing it, or scopes an empty name,
 * returns the empty string so callers can name it malformed
 * instead of silently treating it as a colour key.
 */
export function themeScopeName(key: string): string | null {
  const trimmed = key.trim();
  if (!trimmed.startsWith('[')) return null;
  const match = /^\[(.+)\]$/.exec(trimmed);
  const name = match?.[1]?.trim() ?? '';
  return name;
}

export interface ThemeCustomizationIssue {
  code:
    | 'customizations-not-object'
    | 'malformed-theme-scope'
    | 'theme-scope-not-object'
    | 'unmapped-color-key'
    | 'invalid-color-value'
    | 'unknown-token-key'
    | 'invalid-token-rule';
  message: string;
  key?: string | undefined;
}

export type ColorSource = 'base' | 'global' | 'theme';

export interface ResolvedColorCustomizations {
  /** Effective VS Code colour keys → hex, base < global < theme. */
  colors: Record<string, string>;
  /** The same resolution projected onto Dockflow theme vars. */
  vars: Record<string, string>;
  /** Where each effective key's winning value came from. */
  sources: Record<string, ColorSource>;
  /** `"[Theme]"` blocks present but for a different theme. */
  ignoredScopes: string[];
  issues: ThemeCustomizationIssue[];
}

export interface ColorCustomizationsInput {
  /** Active theme id, as in `workbench.colorTheme`. */
  themeId: string;
  /** Active theme label; a scope may name either. */
  themeLabel?: string | undefined;
  /** The active theme's own `colors`, lowest precedence. */
  baseColors?: Record<string, unknown> | undefined;
  /** Raw `workbench.colorCustomizations` value from settings. */
  customizations: unknown;
}

function scopeMatches(
  name: string,
  input: { themeId: string; themeLabel?: string | undefined },
): boolean {
  return name === input.themeId || (input.themeLabel !== undefined && name === input.themeLabel);
}

/**
 * Resolve `workbench.colorCustomizations` for the active theme.
 * Precedence is VS Code's: the theme's own colours, then global
 * customisations, then the active theme's scoped block.
 */
export function resolveColorCustomizations(
  input: ColorCustomizationsInput,
): ResolvedColorCustomizations {
  const colors: Record<string, string> = {};
  const sources: Record<string, ColorSource> = {};
  const ignoredScopes: string[] = [];
  const issues: ThemeCustomizationIssue[] = [];

  const apply = (entries: Record<string, unknown>, source: ColorSource) => {
    for (const [key, value] of Object.entries(entries)) {
      const hex = normalizeHexColor(value);
      if (!hex) {
        issues.push({
          code: 'invalid-color-value',
          message: `Colour customisation ${key} is not a hex colour: ${String(value)}`,
          key,
        });
        continue;
      }
      colors[key] = hex;
      sources[key] = source;
      if (!Object.hasOwn(VSCODE_COLOR_MAP, key)) {
        issues.push({
          code: 'unmapped-color-key',
          message: `Colour key ${key} has no Dockflow theme var yet`,
          key,
        });
      }
    }
  };

  if (input.baseColors) apply(input.baseColors, 'base');

  if (input.customizations !== undefined && !isRecord(input.customizations)) {
    issues.push({
      code: 'customizations-not-object',
      message: 'workbench.colorCustomizations is not an object',
    });
  } else if (isRecord(input.customizations)) {
    const globalEntries: Record<string, unknown> = {};
    const themeEntries: Record<string, unknown>[] = [];
    for (const [key, value] of Object.entries(input.customizations)) {
      const scope = themeScopeName(key);
      if (scope === null) {
        globalEntries[key] = value;
        continue;
      }
      if (scope === '') {
        issues.push({
          code: 'malformed-theme-scope',
          message: `Malformed theme scope key: ${key}`,
          key,
        });
        continue;
      }
      if (!scopeMatches(scope, input)) {
        ignoredScopes.push(scope);
        continue;
      }
      if (!isRecord(value)) {
        issues.push({
          code: 'theme-scope-not-object',
          message: `Theme scope [${scope}] is not an object of colour keys`,
          key,
        });
        continue;
      }
      themeEntries.push(value);
    }
    apply(globalEntries, 'global');
    for (const entries of themeEntries) apply(entries, 'theme');
  }

  const vars: Record<string, string> = {};
  for (const [key, hex] of Object.entries(colors)) {
    const cssVar = VSCODE_COLOR_MAP[key];
    if (cssVar) vars[cssVar] = hex;
  }
  return { colors, vars, sources, ignoredScopes, issues };
}

/** The simple token keys VS Code documents for tokenColorCustomizations. */
export const TOKEN_CUSTOMIZATION_KEYS = [
  'comments',
  'strings',
  'keywords',
  'numbers',
  'types',
  'functions',
  'variables',
] as const;

export type TokenCustomizationKey = (typeof TOKEN_CUSTOMIZATION_KEYS)[number];

export interface TokenColorSetting {
  foreground?: string | undefined;
  fontStyle?: string | undefined;
}

export interface TextMateRule {
  scope: string[];
  foreground?: string | undefined;
  fontStyle?: string | undefined;
}

export interface ResolvedTokenColorCustomizations {
  /** Simple keys (`comments`, `strings`, …) after scope resolution. */
  simple: Partial<Record<TokenCustomizationKey, TokenColorSetting>>;
  /** textMateRules, global then theme-scoped, same-scope merged. */
  textMateRules: TextMateRule[];
  ignoredScopes: string[];
  issues: ThemeCustomizationIssue[];
}

function parseTokenSetting(
  key: string,
  value: unknown,
  issues: ThemeCustomizationIssue[],
): TokenColorSetting | null {
  if (typeof value === 'string') {
    const hex = normalizeHexColor(value);
    if (!hex) {
      issues.push({
        code: 'invalid-color-value',
        message: `Token colour ${key} is not a hex colour: ${value}`,
        key,
      });
      return null;
    }
    return { foreground: hex };
  }
  if (isRecord(value)) {
    const setting: TokenColorSetting = {};
    if (value.foreground !== undefined) {
      const hex = normalizeHexColor(value.foreground);
      if (!hex) {
        issues.push({
          code: 'invalid-color-value',
          message: `Token colour ${key}.foreground is not a hex colour: ${String(value.foreground)}`,
          key,
        });
        return null;
      }
      setting.foreground = hex;
    }
    if (typeof value.fontStyle === 'string') setting.fontStyle = value.fontStyle;
    return setting;
  }
  issues.push({
    code: 'invalid-token-rule',
    message: `Token colour ${key} is neither a hex string nor a settings object`,
    key,
  });
  return null;
}

function parseTextMateRules(value: unknown, issues: ThemeCustomizationIssue[]): TextMateRule[] {
  if (!Array.isArray(value)) {
    issues.push({
      code: 'invalid-token-rule',
      message: 'textMateRules is not an array of rules',
      key: 'textMateRules',
    });
    return [];
  }
  const rules: TextMateRule[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || !isRecord(entry.settings)) {
      issues.push({
        code: 'invalid-token-rule',
        message: 'textMateRules entry has no settings object',
        key: 'textMateRules',
      });
      continue;
    }
    const rawScope = entry.scope;
    const scope = (
      typeof rawScope === 'string'
        ? rawScope.split(',')
        : Array.isArray(rawScope)
          ? rawScope.filter((part): part is string => typeof part === 'string')
          : []
    )
      .map((part) => part.trim())
      .filter(Boolean);
    if (scope.length === 0) {
      issues.push({
        code: 'invalid-token-rule',
        message: 'textMateRules entry has no scope',
        key: 'textMateRules',
      });
      continue;
    }
    const setting = parseTokenSetting(scope.join(','), entry.settings, issues);
    if (setting) rules.push({ scope, ...setting });
  }
  return rules;
}

/**
 * Resolve `editor.tokenColorCustomizations` for the active theme:
 * global simple keys and textMateRules first, then the active
 * theme's `"[Theme]"` block overriding per key / per scope.
 */
export function resolveTokenColorCustomizations(input: {
  themeId: string;
  themeLabel?: string | undefined;
  customizations: unknown;
}): ResolvedTokenColorCustomizations {
  const simple: Partial<Record<TokenCustomizationKey, TokenColorSetting>> = {};
  const rulesByScope = new Map<string, TextMateRule>();
  const ignoredScopes: string[] = [];
  const issues: ThemeCustomizationIssue[] = [];

  const applyBlock = (block: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(block)) {
      if (key === 'textMateRules') {
        for (const rule of parseTextMateRules(value, issues)) {
          const id = rule.scope.join(',');
          const existing = rulesByScope.get(id);
          rulesByScope.set(id, existing ? { ...existing, ...rule } : rule);
        }
        continue;
      }
      if (!(TOKEN_CUSTOMIZATION_KEYS as readonly string[]).includes(key)) {
        issues.push({
          code: 'unknown-token-key',
          message: `Unknown editor.tokenColorCustomizations key: ${key}`,
          key,
        });
        continue;
      }
      const setting = parseTokenSetting(key, value, issues);
      if (setting) {
        const tokenKey = key as TokenCustomizationKey;
        simple[tokenKey] = { ...simple[tokenKey], ...setting };
      }
    }
  };

  if (input.customizations !== undefined && !isRecord(input.customizations)) {
    issues.push({
      code: 'customizations-not-object',
      message: 'editor.tokenColorCustomizations is not an object',
    });
  } else if (isRecord(input.customizations)) {
    const globalBlock: Record<string, unknown> = {};
    const themeBlocks: Record<string, unknown>[] = [];
    for (const [key, value] of Object.entries(input.customizations)) {
      const scope = themeScopeName(key);
      if (scope === null) {
        globalBlock[key] = value;
        continue;
      }
      if (scope === '') {
        issues.push({
          code: 'malformed-theme-scope',
          message: `Malformed theme scope key: ${key}`,
          key,
        });
        continue;
      }
      if (!scopeMatches(scope, input)) {
        ignoredScopes.push(scope);
        continue;
      }
      if (!isRecord(value)) {
        issues.push({
          code: 'theme-scope-not-object',
          message: `Theme scope [${scope}] is not an object of token colours`,
          key,
        });
        continue;
      }
      themeBlocks.push(value);
    }
    applyBlock(globalBlock);
    for (const block of themeBlocks) applyBlock(block);
  }

  return { simple, textMateRules: [...rulesByScope.values()], ignoredScopes, issues };
}

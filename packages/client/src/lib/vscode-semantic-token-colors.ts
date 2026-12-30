/**
 * VS Code semantic token colours (parity §17, PLAN row 50): the
 * `semanticHighlighting` + `semanticTokenColors` half of a VS Code
 * colour-theme document, plus the matching
 * `editor.semanticTokenColorCustomizations` setting. Workbench
 * `colors` import lives in theme-stack, `tokenColors` export/parse
 * and per-theme colour customisations are sibling slices; semantic
 * rules were the remaining named gap.
 *
 * A semantic selector is `type(.modifier)*(:language)?`, where the
 * type may be `*` (any type), e.g. `variable.readonly`,
 * `property.declaration:typescript`, `*.deprecated`. A rule value
 * is a hex colour string or a style object (`foreground` plus
 * `bold` / `italic` / `underline` / `strikethrough` booleans).
 *
 * Pure and fail-closed: only hex colours land (short forms expand,
 * Monaco refuses short hex), a malformed selector or style is named
 * in `invalid` and never guessed, and extension-contributed
 * (non-standard) types/modifiers are preserved as rules and named
 * in `customTypes` / `customModifiers`, never dropped. Bare
 * standard types also project onto the `--editor-*` syntax vars
 * Monaco paints from; modifier/language rules stay semantic rules,
 * which is what `toMonacoSemanticTokenColors` hands to Monaco's
 * `semanticTokenColors` theme field. Wiring the projection into
 * `buildMonacoTheme` / profile resolution remains.
 */

/** Semantic token types VS Code standardises. */
export const VSCODE_SEMANTIC_TOKEN_TYPES = [
  'namespace',
  'class',
  'enum',
  'interface',
  'struct',
  'typeParameter',
  'type',
  'parameter',
  'variable',
  'property',
  'enumMember',
  'decorator',
  'event',
  'function',
  'method',
  'macro',
  'label',
  'comment',
  'string',
  'keyword',
  'number',
  'regexp',
  'operator',
] as const;

/** Semantic token modifiers VS Code standardises. */
export const VSCODE_SEMANTIC_TOKEN_MODIFIERS = [
  'declaration',
  'definition',
  'readonly',
  'static',
  'deprecated',
  'abstract',
  'async',
  'modification',
  'documentation',
  'defaultLibrary',
] as const;

/** Bare semantic type (or exact selector) → Dockflow syntax var. */
export const SEMANTIC_SELECTOR_VARS: Record<string, string> = {
  namespace: '--editor-namespace',
  class: '--editor-type',
  enum: '--editor-enum',
  interface: '--editor-type',
  struct: '--editor-type',
  typeParameter: '--editor-type-parameter',
  type: '--editor-type',
  parameter: '--editor-parameter',
  variable: '--editor-variable',
  'variable.readonly': '--editor-readonly',
  property: '--editor-property',
  enumMember: '--editor-enum-member',
  decorator: '--editor-decorator',
  event: '--editor-event',
  function: '--editor-function',
  method: '--editor-function',
  macro: '--editor-macro',
  label: '--editor-label',
  comment: '--editor-comment',
  string: '--editor-string',
  keyword: '--editor-keyword',
  number: '--editor-number',
  regexp: '--editor-regexp',
  operator: '--editor-operator',
};

export interface SemanticTokenStyle {
  foreground?: string | undefined;
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  underline?: boolean | undefined;
  strikethrough?: boolean | undefined;
}

export interface SemanticTokenRule {
  /** Selector as written, e.g. `variable.readonly:typescript`. */
  selector: string;
  /** Token type, or `*` for any type. */
  type: string;
  modifiers: string[];
  /** Language id the rule is scoped to, when written. */
  language?: string | undefined;
  style: SemanticTokenStyle;
  /** Position in the source document; later rules win ties. */
  order: number;
}

export interface SemanticTokenIssue {
  selector: string;
  reason:
    | 'malformed-selector'
    | 'not-hex'
    | 'malformed-style'
    | 'unknown-style-key'
    | 'malformed-document'
    | 'malformed-scope';
}

export interface SemanticTokenColorsParse {
  /** Theme `semanticHighlighting` flag; null when not declared. */
  semanticHighlighting: boolean | null;
  rules: SemanticTokenRule[];
  /** Syntax vars projected from bare/exact selectors with a var. */
  vars: Record<string, string>;
  /** Non-standard types preserved as rules, sorted. */
  customTypes: string[];
  /** Non-standard modifiers preserved as rules, sorted. */
  customModifiers: string[];
  invalid: SemanticTokenIssue[];
}

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const SELECTOR = /^(\*|[A-Za-z][A-Za-z0-9_-]*)((?:\.[A-Za-z][A-Za-z0-9_-]*)*)(?::([\w+#-]+))?$/;
const STYLE_FLAGS = ['bold', 'italic', 'underline', 'strikethrough'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Normalised hex (`#abc` → `#aabbcc`), or null when not hex. */
export function normalizeSemanticHex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (!HEX.test(trimmed)) return null;
  const digits = trimmed.slice(1);
  if (digits.length === 3 || digits.length === 4) {
    return `#${[...digits].map((digit) => digit + digit).join('')}`;
  }
  return trimmed;
}

function parseStyle(
  selector: string,
  value: unknown,
  invalid: SemanticTokenIssue[],
): SemanticTokenStyle | null {
  if (typeof value === 'string') {
    const foreground = normalizeSemanticHex(value);
    if (!foreground) invalid.push({ selector, reason: 'not-hex' });
    return foreground ? { foreground } : null;
  }
  if (!isRecord(value)) {
    invalid.push({ selector, reason: 'malformed-style' });
    return null;
  }
  const style: SemanticTokenStyle = {};
  for (const [key, entry] of Object.entries(value)) {
    if (key === 'foreground') {
      const foreground = normalizeSemanticHex(entry);
      if (!foreground) invalid.push({ selector, reason: 'not-hex' });
      else style.foreground = foreground;
    } else if ((STYLE_FLAGS as readonly string[]).includes(key)) {
      if (typeof entry === 'boolean') style[key as (typeof STYLE_FLAGS)[number]] = entry;
      else invalid.push({ selector, reason: 'malformed-style' });
    } else {
      invalid.push({ selector, reason: 'unknown-style-key' });
    }
  }
  return Object.keys(style).length > 0 ? style : null;
}

/** One `semanticTokenColors` record → rules, vars and named issues. */
function parseRuleRecord(record: Record<string, unknown>, orderOffset: number) {
  const rules: SemanticTokenRule[] = [];
  const vars: Record<string, string> = {};
  const customTypes = new Set<string>();
  const customModifiers = new Set<string>();
  const invalid: SemanticTokenIssue[] = [];
  let order = orderOffset;
  for (const [rawSelector, value] of Object.entries(record)) {
    const selector = rawSelector.trim();
    const match = SELECTOR.exec(selector);
    if (!match) {
      invalid.push({ selector: rawSelector, reason: 'malformed-selector' });
      continue;
    }
    const style = parseStyle(selector, value, invalid);
    if (!style) continue;
    const type = match[1] as string;
    const modifiers = (match[2] ?? '').split('.').filter(Boolean);
    const language = match[3];
    rules.push({
      selector,
      type,
      modifiers,
      ...(language ? { language } : {}),
      style,
      order: order++,
    });
    if (type !== '*' && !(VSCODE_SEMANTIC_TOKEN_TYPES as readonly string[]).includes(type)) {
      customTypes.add(type);
    }
    for (const modifier of modifiers) {
      if (!(VSCODE_SEMANTIC_TOKEN_MODIFIERS as readonly string[]).includes(modifier)) {
        customModifiers.add(modifier);
      }
    }
    const themeVar = SEMANTIC_SELECTOR_VARS[selector];
    if (themeVar && style.foreground) vars[themeVar] = style.foreground;
  }
  return { rules, vars, customTypes, customModifiers, invalid, nextOrder: order };
}

/**
 * A VS Code theme document's `semanticTokenColors` → normalised
 * rules plus the syntax vars bare selectors project onto. A
 * document without the field parses to no rules, not an error.
 */
export function parseSemanticTokenColors(doc: unknown): SemanticTokenColorsParse {
  const empty: SemanticTokenColorsParse = {
    semanticHighlighting: null,
    rules: [],
    vars: {},
    customTypes: [],
    customModifiers: [],
    invalid: [],
  };
  if (!isRecord(doc)) return empty;
  const semanticHighlighting =
    typeof doc.semanticHighlighting === 'boolean' ? doc.semanticHighlighting : null;
  if (doc.semanticTokenColors === undefined) return { ...empty, semanticHighlighting };
  if (!isRecord(doc.semanticTokenColors)) {
    return {
      ...empty,
      semanticHighlighting,
      invalid: [{ selector: 'semanticTokenColors', reason: 'malformed-document' }],
    };
  }
  const parsed = parseRuleRecord(doc.semanticTokenColors, 0);
  return {
    semanticHighlighting,
    rules: parsed.rules,
    vars: parsed.vars,
    customTypes: [...parsed.customTypes].sort(),
    customModifiers: [...parsed.customModifiers].sort(),
    invalid: parsed.invalid,
  };
}

/**
 * Effective style for one semantic token: every matching rule
 * contributes, applied least- to most-specific so a specific rule
 * overrides per property and inherits the rest (a bold-only
 * `*.readonly` keeps the `variable` foreground). Specificity is
 * exact type over `*`, then more modifiers, then a language-scoped
 * rule over a generic one; ties go to the later rule. A rule
 * matches when its type matches (or is `*`), all its modifiers are
 * present on the token, and its language, when written, equals the
 * token's language. Returns null when nothing matches.
 */
export function resolveSemanticTokenStyle(
  rules: SemanticTokenRule[],
  token: { type: string; modifiers?: string[] | undefined; language?: string | undefined },
): SemanticTokenStyle | null {
  const modifiers = new Set(token.modifiers ?? []);
  const matching = rules.filter(
    (rule) =>
      (rule.type === '*' || rule.type === token.type) &&
      rule.modifiers.every((modifier) => modifiers.has(modifier)) &&
      (rule.language === undefined || rule.language === token.language),
  );
  if (matching.length === 0) return null;
  const specificity = (rule: SemanticTokenRule) =>
    [
      rule.type === '*' ? 0 : 1,
      rule.modifiers.length,
      rule.language === undefined ? 0 : 1,
      rule.order,
    ] as const;
  matching.sort((a, b) => {
    const left = specificity(a);
    const right = specificity(b);
    for (let index = 0; index < left.length; index++) {
      const delta = (left[index] ?? 0) - (right[index] ?? 0);
      if (delta !== 0) return delta;
    }
    return 0;
  });
  const style: SemanticTokenStyle = {};
  for (const rule of matching) Object.assign(style, rule.style);
  return style;
}

export interface SemanticCustomizationsResolution {
  /** Effective `enabled` (theme-scoped wins); null when undeclared. */
  enabled: boolean | null;
  /** Base rules with customisation rules appended (later wins). */
  rules: SemanticTokenRule[];
  vars: Record<string, string>;
  /** `"[Theme]"` scopes for other themes, named and not applied. */
  ignoredScopes: string[];
  invalid: SemanticTokenIssue[];
}

/**
 * Resolve `editor.semanticTokenColorCustomizations` for the active
 * theme: global `enabled`/`rules` first, then the active theme's
 * `"[Theme]"` block (matched by id or label, both accepted in the
 * wild) overriding. Scopes for other themes are reported in
 * `ignoredScopes`, never applied and never errors.
 */
export function resolveSemanticTokenCustomizations(input: {
  customizations: unknown;
  themeId?: string | undefined;
  themeLabel?: string | undefined;
  baseRules?: SemanticTokenRule[] | undefined;
}): SemanticCustomizationsResolution {
  const baseRules = input.baseRules ?? [];
  const result: SemanticCustomizationsResolution = {
    enabled: null,
    rules: [...baseRules],
    vars: {},
    ignoredScopes: [],
    invalid: [],
  };
  if (!isRecord(input.customizations)) return result;
  let order = baseRules.reduce((max, rule) => Math.max(max, rule.order + 1), 0);
  const applyBlock = (block: Record<string, unknown>) => {
    if (typeof block.enabled === 'boolean') result.enabled = block.enabled;
    if (block.rules === undefined) return;
    if (!isRecord(block.rules)) {
      result.invalid.push({ selector: 'rules', reason: 'malformed-document' });
      return;
    }
    const parsed = parseRuleRecord(block.rules, order);
    order = parsed.nextOrder;
    result.rules.push(...parsed.rules);
    Object.assign(result.vars, parsed.vars);
    result.invalid.push(...parsed.invalid);
  };
  applyBlock(input.customizations);
  for (const [key, value] of Object.entries(input.customizations)) {
    if (key === 'enabled' || key === 'rules') continue;
    const scope = /^\[(.+)\]$/.exec(key.trim())?.[1]?.trim();
    if (!scope) {
      result.invalid.push({ selector: key, reason: 'malformed-scope' });
      continue;
    }
    if (scope !== input.themeId && scope !== input.themeLabel) {
      result.ignoredScopes.push(scope);
      continue;
    }
    if (!isRecord(value)) {
      result.invalid.push({ selector: key, reason: 'malformed-scope' });
      continue;
    }
    applyBlock(value);
  }
  result.ignoredScopes.sort();
  return result;
}

/**
 * Rules → Monaco's `semanticTokenColors` record: a foreground-only
 * rule stays a colour string, styled rules become style objects.
 * Later rules for the same selector win, as in the source document.
 */
export function toMonacoSemanticTokenColors(
  rules: SemanticTokenRule[],
): Record<string, string | SemanticTokenStyle> {
  const record: Record<string, string | SemanticTokenStyle> = {};
  for (const rule of [...rules].sort((a, b) => a.order - b.order)) {
    const flags = STYLE_FLAGS.filter((flag) => rule.style[flag] !== undefined);
    record[rule.selector] =
      flags.length === 0 && rule.style.foreground ? rule.style.foreground : { ...rule.style };
  }
  return record;
}

export interface SemanticTokenColorsExport {
  /** Theme-document fragment, ready to merge into an exported theme. */
  document: { semanticHighlighting: true; semanticTokenColors: Record<string, string> };
  /** Selectors emitted, sorted. */
  exportedSelectors: string[];
  /** Mapped vars present but not hex, named rather than emitted. */
  skipped: { var: string; reason: 'not-hex' }[];
}

/**
 * Resolved Dockflow syntax vars → the `semanticTokenColors`
 * fragment of a VS Code theme document (the export counterpart of
 * `parseSemanticTokenColors`). Types sharing one var (class /
 * interface / struct / type) each emit that var's colour, so the
 * fragment round-trips back to the same vars.
 */
export function exportSemanticTokenColors(
  vars: Record<string, string>,
): SemanticTokenColorsExport {
  const semanticTokenColors: Record<string, string> = {};
  const skipped: SemanticTokenColorsExport['skipped'] = [];
  const seenSkipped = new Set<string>();
  for (const selector of Object.keys(SEMANTIC_SELECTOR_VARS).sort()) {
    const themeVar = SEMANTIC_SELECTOR_VARS[selector] as string;
    if (!Object.hasOwn(vars, themeVar)) continue;
    const foreground = normalizeSemanticHex(vars[themeVar]);
    if (!foreground) {
      if (!seenSkipped.has(themeVar)) {
        seenSkipped.add(themeVar);
        skipped.push({ var: themeVar, reason: 'not-hex' });
      }
      continue;
    }
    semanticTokenColors[selector] = foreground;
  }
  return {
    document: { semanticHighlighting: true, semanticTokenColors },
    exportedSelectors: Object.keys(semanticTokenColors).sort(),
    skipped,
  };
}

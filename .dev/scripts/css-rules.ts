/** Parsed stylesheet access for unit tests (PLAN row 34).
 *
 * Source-snippet pins (`expect(css).toContain('--x: var(--y)')`) pin
 * spelling and whitespace: a reformat breaks them and a rule that
 * moved under the wrong selector still passes. Parsing the sheet
 * into rules (selector list + at-rule context + declarations) lets
 * tests assert the stylesheet's actual contract — which selector
 * carries which declaration value — tolerant of formatting, order
 * of unrelated rules, and comments.
 */

export interface CssRule {
  /** Full selector prelude, whitespace-normalised. */
  selector: string;
  /** Individual selectors from the comma list, normalised. */
  selectors: string[];
  /** Enclosing at-rules, outermost first (`@media (pointer: coarse)`). */
  context: string[];
  /** Property -> value (whitespace-normalised, last wins in a rule). */
  declarations: Record<string, string>;
}

export interface ParsedCss {
  rules: CssRule[];
  /** `@import` targets in order. */
  imports: string[];
  /** Every individual selector in the sheet. */
  selectors: Set<string>;
  /** Every enclosing at-rule prelude in the sheet. */
  contexts: Set<string>;
  /** Declaration value for an exact selector + property, last rule wins. */
  declaration: (selector: string, property: string) => string | undefined;
  /** Declaration value for the last rule whose selector contains `part`. */
  declarationWhere: (part: string, property: string) => string | undefined;
  /** Whether any selector contains `part` (normalised). */
  hasSelector: (part: string) => boolean;
  /** Custom property name -> value, last declaration wins. */
  customProperties: Map<string, string>;
  /** Every declared value of a custom property, in sheet order. */
  customPropertyValues: (name: string) => string[];
  /** Every declared value of a property, in sheet order. */
  values: (property: string) => string[];
}

function normalise(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\[([\w-]+)=["']?([\w-]+)["']?\]/g, '[$1="$2"]')
    .trim();
}

/** Split on a delimiter at paren/bracket depth 0, string-aware. */
function splitTopLevel(text: string, delimiter: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] ?? '';
    if (quote) {
      if (ch === quote && text[i - 1] !== '\\') quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    else if (ch === delimiter && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

function parseDeclarations(body: string): Record<string, string> {
  const declarations: Record<string, string> = {};
  for (const chunk of splitTopLevel(body, ';')) {
    const colon = chunk.indexOf(':');
    if (colon <= 0) continue;
    const property = chunk.slice(0, colon).trim();
    if (!/^(--[\w-]+|-?[_a-zA-Z][\w-]*)$/.test(property)) continue;
    declarations[property] = normalise(chunk.slice(colon + 1));
  }
  return declarations;
}

/** Index of the next top-level `{` or `;` at/after `from`. */
function scanPrelude(body: string, from: number): number {
  let depth = 0;
  let quote = '';
  for (let j = from; j < body.length; j++) {
    const ch = body[j] ?? '';
    if (quote) {
      if (ch === quote && body[j - 1] !== '\\') quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (depth === 0 && (ch === '{' || ch === ';')) return j;
  }
  return body.length;
}

/** Index just past the balanced `}` closing a body opened before `from`. */
function scanBody(body: string, from: number): number {
  let braces = 1;
  let quote = '';
  for (let k = from; k < body.length && braces > 0; k++) {
    const ch = body[k] ?? '';
    if (quote) {
      if (ch === quote && body[k - 1] !== '\\') quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '{') braces++;
    else if (ch === '}') braces--;
    if (braces === 0) return k + 1;
  }
  return body.length;
}

/** Parse a stylesheet into rules, imports and lookup helpers. */
export function parseCss(text: string): ParsedCss {
  const source = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: CssRule[] = [];
  const imports: string[] = [];

  const walk = (body: string, context: string[]): void => {
    let i = 0;
    while (i < body.length) {
      const j = scanPrelude(body, i);
      const prelude = normalise(body.slice(i, j));
      if (j >= body.length) break;
      if (body[j] === ';') {
        const imported = prelude.match(/^@import\s+(?:url\()?["']?([^"')]+)["']?\)?/);
        if (imported?.[1]) imports.push(imported[1]);
        i = j + 1;
        continue;
      }
      const k = scanBody(body, j + 1);
      const inner = body.slice(j + 1, k - 1);
      if (/^@(media|supports|layer|container|scope)\b/.test(prelude)) {
        walk(inner, [...context, prelude]);
      } else if (prelude.startsWith('@')) {
        // @keyframes/@font-face/@property: declarations (or keyframe
        // blocks, kept as nested rules under the at-rule context).
        if (inner.includes('{')) walk(inner, [...context, prelude]);
        else {
          rules.push({
            selector: prelude,
            selectors: [prelude],
            context,
            declarations: parseDeclarations(inner),
          });
        }
      } else if (prelude) {
        // A rule may nest (CSS nesting): declarations sit alongside
        // nested blocks; parse both.
        rules.push({
          selector: prelude,
          selectors: splitTopLevel(prelude, ',').map(normalise).filter(Boolean),
          context,
          declarations: parseDeclarations(inner.replace(/[^{}]+\{[^{}]*\}/g, '')),
        });
        if (inner.includes('{')) walk(inner, [...context, prelude]);
      }
      i = k;
    }
  };
  walk(source, []);

  const selectors = new Set(rules.flatMap((rule) => rule.selectors));
  const contexts = new Set(rules.flatMap((rule) => rule.context));
  const customProperties = new Map<string, string>();
  for (const rule of rules) {
    for (const [property, value] of Object.entries(rule.declarations)) {
      if (property.startsWith('--')) customProperties.set(property, value);
    }
  }
  const findDeclaration = (
    match: (rule: CssRule) => boolean,
    property: string,
  ): string | undefined => {
    let found: string | undefined;
    for (const rule of rules) {
      if (match(rule) && property in rule.declarations) found = rule.declarations[property];
    }
    return found;
  };
  return {
    rules,
    imports,
    selectors,
    contexts,
    declaration: (selector, property) =>
      findDeclaration((rule) => rule.selectors.includes(normalise(selector)), property),
    declarationWhere: (part, property) =>
      findDeclaration(
        (rule) => rule.selectors.some((selector) => selector.includes(normalise(part))),
        property,
      ),
    hasSelector: (part) => [...selectors].some((selector) => selector.includes(normalise(part))),
    customProperties,
    customPropertyValues: (name) =>
      rules.flatMap((rule) => (name in rule.declarations ? [rule.declarations[name] ?? ''] : [])),
    values: (property) =>
      rules.flatMap((rule) =>
        property in rule.declarations ? [rule.declarations[property] ?? ''] : [],
      ),
  };
}

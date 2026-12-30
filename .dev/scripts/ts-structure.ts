/** Parsed module structure for unit tests (PLAN row 34).
 *
 * Source-snippet pins (`expect(source).toContain("recordVersion('x'")`)
 * pin spelling and whitespace: a reformat breaks them and a call that
 * moved into dead code still passes. Tokenising the module (comments,
 * strings, templates and regex literals handled) and extracting its
 * wiring — imports with binding names, call expressions with their
 * first string argument, JSX tags, string-array literals — lets tests
 * assert exact wiring sets, tolerant of formatting and statement
 * order. The TypeScript 7 package ships no JS compiler API, so this
 * is a tokenizer, not a full parser: it reads structure, it does not
 * type-check or evaluate.
 */

export interface TsStructure {
  /** `specifier` or `specifier:name` for every imported binding. */
  imports: string[];
  /** `callee` or `callee('first-string-arg')` for every call. */
  calls: string[];
  /**
   * Calls with token-normalised arguments (`setDraft(trimmed)`,
   * `view.getUint32(0, false)`), unique and sorted; argument lists
   * rendering over 200 characters are omitted.
   */
  callArgs: string[];
  /** JSX element tag names, unique and sorted. */
  jsxTags: string[];
  /** Every all-string array literal, as its exact element list. */
  stringArrays: string[][];
  /** Every string literal in the module, unique and sorted. */
  stringLiterals: string[];
  /**
   * Object properties whose value is an arrow function, as
   * token-normalised source (`(query) => (query.state.data?.x ? false
   * : 60000)`) so tests can evaluate the real callback behaviour.
   */
  arrowProperties: Record<string, string>;
  /** Every identifier in the module, unique and sorted. */
  identifiers: string[];
  /** Member chains (`watcherExcludeRef.current`), unique and sorted. */
  memberChains: string[];
  /** Every all-identifier array literal (effect dep lists), exact. */
  identifierArrays: string[][];
  /**
   * Equality comparisons with simple operands, token-normalised
   * (`event.request.destination !== 'document'`), unique and sorted.
   */
  comparisons: string[];
  /**
   * JSX opening tags with props, in source order, duplicates kept
   * (`PanelErrorBoundary compact label="Dock"`,
   * `iframe name={browserFrameName(tabId)}`).
   */
  jsxUsages: string[];
  /** Object properties with a string value: key -> sorted values. */
  stringProperties: Record<string, string[]>;
  /** Template literals, static text with `${}` for interpolations. */
  templates: string[];
}

interface Token {
  kind: 'ident' | 'string' | 'number' | 'punct';
  value: string;
  /** Static text of a template literal, `${}` per interpolation. */
  template?: string;
}

// `}` is excluded: after a JSX attribute expression (`onDelete={fn} />`)
// a slash closes the tag, and a regex there is vanishingly rare.
const REGEX_ALLOWED_AFTER = new Set([
  '(',
  ',',
  '=',
  ':',
  '[',
  '!',
  '&',
  '|',
  '?',
  '{',
  ';',
  'return',
  'case',
  'typeof',
]);

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const push = (kind: Token['kind'], value: string) => tokens.push({ kind, value });
  while (i < text.length) {
    const ch = text[i] ?? '';
    const next = text[i + 1] ?? '';
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i = text.indexOf('*/', i + 2);
      i = i === -1 ? text.length : i + 2;
      continue;
    }
    if (ch === "'" || ch === '"') {
      let value = '';
      i += 1;
      while (i < text.length && text[i] !== ch) {
        if (text[i] === '\\') {
          value += text[i + 1] ?? '';
          i += 2;
        } else {
          value += text[i];
          i += 1;
        }
      }
      i += 1;
      push('string', value);
      continue;
    }
    if (ch === '`') {
      // Template literal: a plain one is a string; an interpolated
      // one tokenises its expressions so calls inside still count.
      let value = '';
      let interpolated = false;
      const statics: string[] = [];
      i += 1;
      while (i < text.length && text[i] !== '`') {
        if (text[i] === '\\') {
          value += text[i + 1] ?? '';
          i += 2;
        } else if (text[i] === '$' && text[i + 1] === '{') {
          interpolated = true;
          statics.push(value);
          value = '';
          let depth = 1;
          let inner = '';
          i += 2;
          while (i < text.length && depth > 0) {
            if (text[i] === '{') depth += 1;
            if (text[i] === '}') depth -= 1;
            if (depth > 0) inner += text[i];
            i += 1;
          }
          tokens.push(...tokenize(inner));
        } else {
          value += text[i];
          i += 1;
        }
      }
      i += 1;
      if (!interpolated) push('string', value);
      else {
        statics.push(value);
        tokens.push({ kind: 'string', value: '', template: statics.join('$' + '{}') });
      }
      continue;
    }
    if (ch === '/') {
      const prev = tokens[tokens.length - 1];
      if (!prev || REGEX_ALLOWED_AFTER.has(prev.value)) {
        // Regex literal: consume to the closing slash, class-aware.
        i += 1;
        let inClass = false;
        while (i < text.length && (inClass || text[i] !== '/') && text[i] !== '\n') {
          if (text[i] === '\\') i += 1;
          else if (text[i] === '[') inClass = true;
          else if (text[i] === ']') inClass = false;
          i += 1;
        }
        i += 1;
        while (i < text.length && /[a-z]/.test(text[i] ?? '')) i += 1;
        push('string', '');
        continue;
      }
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let value = '';
      while (i < text.length && /[\w$]/.test(text[i] ?? '')) {
        value += text[i];
        i += 1;
      }
      push('ident', value);
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let value = '';
      while (i < text.length && /[\w.]/.test(text[i] ?? '')) {
        value += text[i];
        i += 1;
      }
      push('number', value);
      continue;
    }
    // Multi-char operators that matter for structure.
    const three = text.slice(i, i + 3);
    const two = text.slice(i, i + 2);
    if (three === '...' || three === '===' || three === '!==') {
      push('punct', three);
      i += 3;
    } else if (
      ['=>', '?.', '??', '&&', '||', '==', '!=', '<=', '>=', '++', '--', '+=', '-=', '**'].includes(
        two,
      )
    ) {
      push('punct', two);
      i += 2;
    } else {
      push('punct', ch);
      i += 1;
    }
  }
  return tokens;
}

/** Token-normalised rendering: `a.b('x', 1)`, strings single-quoted. */
function renderTokens(parts: Token[]): string {
  let out = '';
  for (const part of parts) {
    const text = part.kind === 'string' ? `'${part.value}'` : part.value;
    if (
      out &&
      !['.', '?.', '(', '[', ')', ']', ';'].includes(part.value) &&
      !out.endsWith('.') &&
      !out.endsWith('?.') &&
      !out.endsWith('(') &&
      !out.endsWith('[') &&
      !out.endsWith(' ')
    ) {
      out += part.value === ',' ? '' : ' ';
    }
    out += text;
    if (part.value === ',') out += ' ';
  }
  return out.trim();
}

/** Simple operand (chain / call / literal) ending before `index`. */
function operandBefore(tokens: Token[], index: number): Token[] {
  let start = index;
  let depth = 0;
  while (start > 0) {
    const prev = tokens[start - 1] as Token;
    if (prev.value === ')' || prev.value === ']') depth += 1;
    else if (prev.value === '(' || prev.value === '[') {
      depth -= 1;
      if (depth < 0) break;
    } else if (
      depth === 0 &&
      prev.kind !== 'ident' &&
      prev.kind !== 'string' &&
      prev.kind !== 'number' &&
      prev.value !== '.' &&
      prev.value !== '?.'
    ) {
      break;
    }
    start -= 1;
    if (depth === 0 && prev.kind !== 'punct') {
      const before = tokens[start - 1];
      if (!before || (before.value !== '.' && before.value !== '?.')) break;
    }
  }
  return tokens.slice(start, index);
}

/** Simple operand (chain / call / literal) starting at `index`. */
function operandAfter(tokens: Token[], index: number): Token[] {
  let end = index;
  let depth = 0;
  while (end < tokens.length) {
    const next = tokens[end] as Token;
    if (next.value === '(' || next.value === '[') depth += 1;
    else if (next.value === ')' || next.value === ']') {
      depth -= 1;
      if (depth < 0) break;
    } else if (
      depth === 0 &&
      next.kind !== 'ident' &&
      next.kind !== 'string' &&
      next.kind !== 'number' &&
      next.value !== '.' &&
      next.value !== '?.'
    ) {
      break;
    }
    end += 1;
    if (depth === 0 && next.kind !== 'punct') {
      const after = tokens[end];
      if (!after || (after.value !== '.' && after.value !== '?.' && after.value !== '(')) break;
    }
  }
  return tokens.slice(index, end);
}

/** Opening-tag usage with props: `Tag flag label="Dock" name={expr}`. */
function jsxUsage(tokens: Token[], tag: string, start: number): string {
  const at = (index: number): Token | undefined => tokens[index];
  // Opening-tag usage with props, duplicates kept: a mount
  // count or a prop wiring is the contract, not the tag name.
  const props: string[] = [];
  let k = start;
  let depth = 0;
  while (k < tokens.length) {
    const inner = at(k) as Token;
    if (depth === 0 && (inner.value === '>' || (inner.value === '/' && at(k + 1)?.value === '>')))
      break;
    if (depth === 0 && inner.kind === 'ident') {
      let name = inner.value;
      while (at(k + 1)?.value === '-' && at(k + 2)?.kind === 'ident') {
        name += `-${at(k + 2)?.value}`;
        k += 2;
      }
      if (at(k + 1)?.value === '=') {
        const valueAt = at(k + 2);
        if (valueAt?.kind === 'string') {
          props.push(`${name}="${valueAt.value}"`);
          k += 3;
          continue;
        }
        if (valueAt?.value === '{') {
          let braceDepth = 0;
          let end = k + 2;
          while (end < tokens.length) {
            if (at(end)?.value === '{') braceDepth += 1;
            if (at(end)?.value === '}') {
              braceDepth -= 1;
              if (braceDepth === 0) break;
            }
            end += 1;
          }
          props.push(`${name}={${renderTokens(tokens.slice(k + 3, end))}}`);
          k = end + 1;
          continue;
        }
      }
      props.push(name);
    }
    if (inner.value === '{') depth += 1;
    if (inner.value === '}') depth -= 1;
    k += 1;
  }
  return props.length > 0 ? `${tag} ${props.join(' ')}` : tag;
}

export function tsStructure(text: string): TsStructure {
  const tokens = tokenize(text);
  const imports = new Set<string>();
  const calls = new Set<string>();
  const callArgs = new Set<string>();
  const jsxTags = new Set<string>();
  const stringArrays: string[][] = [];
  const stringLiterals = new Set<string>();
  const arrowProperties: Record<string, string> = {};
  const identifiers = new Set<string>();
  const memberChains = new Set<string>();
  const identifierArrays: string[][] = [];
  const comparisons = new Set<string>();
  const jsxUsages: string[] = [];
  const stringProperties = new Map<string, Set<string>>();
  const templates = new Set<string>();
  const at = (index: number): Token | undefined => tokens[index];

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i] as Token;
    if (token.kind === 'string' && token.value !== '') stringLiterals.add(token.value);
    if (token.template) templates.add(token.template);
    if (token.kind === 'ident') identifiers.add(token.value);

    // Member chain: ident(.ident|?.ident)+ not preceded by a dot.
    if (token.kind === 'ident' && at(i - 1)?.value !== '.' && at(i - 1)?.value !== '?.') {
      let chain = token.value;
      let j = i;
      while (
        (at(j + 1)?.value === '.' || at(j + 1)?.value === '?.') &&
        at(j + 2)?.kind === 'ident'
      ) {
        chain += `${at(j + 1)?.value}${at(j + 2)?.value}`;
        j += 2;
      }
      if (j > i) memberChains.add(chain);
    }

    // Equality comparison between simple operands.
    if (['===', '!==', '==', '!='].includes(token.value)) {
      const left = operandBefore(tokens, i);
      const right = operandAfter(tokens, i + 1);
      if (left.length > 0 && right.length > 0) {
        comparisons.add(`${renderTokens(left)} ${token.value} ${renderTokens(right)}`);
      }
    }

    // Object property with a string value: key: 'value' after { or ,
    if (
      (token.kind === 'ident' || token.kind === 'string') &&
      at(i + 1)?.value === ':' &&
      at(i + 2)?.kind === 'string' &&
      (at(i + 2)?.value ?? '') !== '' &&
      (at(i - 1)?.value === '{' || at(i - 1)?.value === ',')
    ) {
      const values = stringProperties.get(token.value) ?? new Set<string>();
      values.add(at(i + 2)?.value ?? '');
      stringProperties.set(token.value, values);
    }

    // import ... from 'spec' / import 'spec' / export ... from 'spec'
    if (token.kind === 'ident' && (token.value === 'import' || token.value === 'export')) {
      let j = i + 1;
      const names: string[] = [];
      let specifier: string | undefined;
      if (at(j)?.kind === 'string') {
        specifier = at(j)?.value;
      } else {
        let depth = 0;
        while (j < tokens.length && j < i + 200) {
          const inner = at(j) as Token;
          if (inner.value === '{') depth += 1;
          if (inner.value === '}') depth -= 1;
          if (
            depth === 1 &&
            inner.kind === 'ident' &&
            inner.value !== 'as' &&
            inner.value !== 'type'
          ) {
            // `a as b` imports a; the alias follows `as`.
            if (at(j - 1)?.value !== 'as') names.push(inner.value);
          }
          if (depth === 0 && inner.kind === 'ident' && inner.value === 'from') {
            specifier = at(j + 1)?.kind === 'string' ? at(j + 1)?.value : undefined;
            break;
          }
          if (depth === 0 && inner.value === ';') break;
          j += 1;
        }
        // Default / namespace binding before the braces.
        const first = at(i + 1);
        if (first?.kind === 'ident' && first.value !== 'type' && first.value !== 'from') {
          names.push('default');
        }
        if (at(i + 1)?.value === '*') names.push('*');
      }
      if (specifier) {
        if (names.length === 0) imports.add(specifier);
        for (const name of names) imports.add(`${specifier}:${name}`);
      }
    }

    // Call: ident(.ident|?.ident)* (
    if (token.kind === 'ident') {
      let j = i;
      let callee = token.value;
      while (
        (at(j + 1)?.value === '.' || at(j + 1)?.value === '?.') &&
        at(j + 2)?.kind === 'ident'
      ) {
        callee += `.${at(j + 2)?.value}`;
        j += 2;
      }
      if (at(j + 1)?.value === '(' && at(i - 1)?.value !== '.') {
        const first = at(j + 2);
        calls.add(
          first?.kind === 'string' && first.value !== '' ? `${callee}('${first.value}')` : callee,
        );
        let depth = 0;
        let end = j + 1;
        while (end < tokens.length) {
          if (at(end)?.value === '(') depth += 1;
          if (at(end)?.value === ')') {
            depth -= 1;
            if (depth === 0) break;
          }
          end += 1;
        }
        const rendered = `${callee}(${renderTokens(tokens.slice(j + 2, end))})`;
        if (rendered.length <= 200) callArgs.add(rendered);
      }
    }

    // JSX tag: <Ident or <ns.Tag where a value cannot precede it.
    if (token.value === '<' && at(i + 1)?.kind === 'ident') {
      const prev = at(i - 1);
      const valueBefore =
        prev &&
        (prev.kind === 'number' ||
          prev.kind === 'string' ||
          prev.value === ')' ||
          prev.value === ']' ||
          (prev.kind === 'ident' && !REGEX_ALLOWED_AFTER.has(prev.value)));
      if (!valueBefore) {
        let tag = at(i + 1)?.value ?? '';
        let j = i + 1;
        while (at(j + 1)?.value === '.' && at(j + 2)?.kind === 'ident') {
          tag += `.${at(j + 2)?.value}`;
          j += 2;
        }
        if (/^[A-Z]/.test(tag) || tag.includes('.')) jsxTags.add(tag);
        jsxUsages.push(jsxUsage(tokens, tag, j + 1));
      }
    }

    // All-string array literal.
    if (token.value === '[') {
      const elements: string[] = [];
      let j = i + 1;
      let ok = true;
      while (j < tokens.length && at(j)?.value !== ']') {
        if (at(j)?.kind === 'string') elements.push(at(j)?.value ?? '');
        else if (at(j)?.value !== ',') {
          ok = false;
          break;
        }
        j += 1;
      }
      if (ok && elements.length > 0 && at(j)?.value === ']') stringArrays.push(elements);
      const idElements: string[] = [];
      let m = i + 1;
      let idOk = true;
      while (m < tokens.length && at(m)?.value !== ']') {
        if (at(m)?.kind === 'ident') idElements.push(at(m)?.value ?? '');
        else if (at(m)?.value !== ',') {
          idOk = false;
          break;
        }
        m += 1;
      }
      if (idOk && idElements.length > 0 && at(m)?.value === ']') {
        identifierArrays.push(idElements);
      }
    }

    // Arrow-function object property: name: (params) => body
    if (token.kind === 'ident' && at(i + 1)?.value === ':' && at(i + 2)?.value === '(') {
      let depth = 0;
      let arrowAt = -1;
      let j = i + 2;
      while (j < tokens.length) {
        const value = at(j)?.value ?? '';
        if (value === '(' || value === '[' || value === '{') depth += 1;
        if (value === ')' || value === ']' || value === '}') {
          if (depth === 0) break;
          depth -= 1;
        }
        if (depth === 0 && value === ',') break;
        if (depth === 0 && value === '=>') arrowAt = j;
        j += 1;
      }
      if (arrowAt > i + 2) {
        arrowProperties[token.value] = tokens
          .slice(i + 2, j)
          .map((part) => (part.kind === 'string' ? JSON.stringify(part.value) : part.value))
          .join(' ');
      }
    }
  }

  return {
    imports: [...imports].sort(),
    calls: [...calls].sort(),
    callArgs: [...callArgs].sort(),
    jsxTags: [...jsxTags].sort(),
    stringArrays,
    stringLiterals: [...stringLiterals].sort(),
    arrowProperties,
    identifiers: [...identifiers].sort(),
    memberChains: [...memberChains].sort(),
    identifierArrays,
    comparisons: [...comparisons].sort(),
    jsxUsages,
    stringProperties: Object.fromEntries(
      [...stringProperties.entries()].sort().map(([key, values]) => [key, [...values].sort()]),
    ),
    templates: [...templates].sort(),
  };
}

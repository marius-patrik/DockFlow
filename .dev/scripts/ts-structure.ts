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
}

interface Token {
  kind: 'ident' | 'string' | 'number' | 'punct';
  value: string;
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
      i += 1;
      while (i < text.length && text[i] !== '`') {
        if (text[i] === '\\') {
          value += text[i + 1] ?? '';
          i += 2;
        } else if (text[i] === '$' && text[i + 1] === '{') {
          interpolated = true;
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

export function tsStructure(text: string): TsStructure {
  const tokens = tokenize(text);
  const imports = new Set<string>();
  const calls = new Set<string>();
  const jsxTags = new Set<string>();
  const stringArrays: string[][] = [];
  const stringLiterals = new Set<string>();
  const arrowProperties: Record<string, string> = {};
  const at = (index: number): Token | undefined => tokens[index];

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i] as Token;
    if (token.kind === 'string' && token.value !== '') stringLiterals.add(token.value);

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
    jsxTags: [...jsxTags].sort(),
    stringArrays,
    stringLiterals: [...stringLiterals].sort(),
    arrowProperties,
  };
}

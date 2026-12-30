import { countAbsenceAssertions } from './count-absence-assertions';
import { IDENT, type SourcePinFile } from './source-pin-audit';
import { callEnd } from './source-pin-audit-call-end';

/**
 * Classify one test file's source-text assertions (PLAN row 34,
 * row-3 wider forms). A pin is an assertion on source text itself:
 * snippet matchers (toContain/toMatch) and exact-text matchers
 * (toBe/toEqual) on a source-bound identifier, method forms
 * (src.includes/indexOf/startsWith/…), a search-result binding
 * (const at = src.indexOf(…); expect(at).toBeGreaterThan(-1)),
 * derived text (src + src, src.trim()), and the direct forms
 * (expect(read('a.ts')).toContain(…), fs.readFileSync, await
 * readFile, Bun.file(…).text()). Parsed structure is not a pin:
 * a `.split(…)` binding asserts exact elements, `.json()` parses,
 * and a direct readback expect(readFileSync(f)).toBe(written)
 * asserts real output.
 */

const SEARCH_METHODS = 'includes|indexOf|lastIndexOf|startsWith|endsWith|match|search';

/** Names that return source text in one test file, helpers included. */
function sourceReaders(text: string): Set<string> {
  const readers = new Set(['readFileSync', 'readFile', 'readSourceWithParts']);
  // Helper definitions whose body is a source read, iterated so a
  // helper wrapping another helper resolves too:
  //   const read = (rel: string) => readFileSync(...)
  //   const readCss = () => read('index.css')
  //   function read(rel: string) { return readFileSync(...); }
  let grew = true;
  while (grew) {
    grew = false;
    const known = [...readers].join('|');
    const patterns = [
      new RegExp(
        `(?:const|let|var)\\s+(${IDENT})\\s*(?::[^=]+)?=\\s*(?:async\\s*)?(?:\\([^)]*\\)|${IDENT})\\s*(?::[^=]+)?=>\\s*\\{?\\s*(?:return\\s+)?(?:await\\s+)?(?:${IDENT}\\.)?(?:${known})\\s*\\(`,
        'g',
      ),
      new RegExp(
        `function\\s+(${IDENT})\\s*\\([^)]*\\)[^{]*\\{\\s*return\\s+(?:await\\s+)?(?:${IDENT}\\.)?(?:${known})\\s*\\(`,
        'g',
      ),
    ];
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) {
        if (match[1] && !readers.has(match[1])) {
          readers.add(match[1]);
          grew = true;
        }
      }
    }
  }
  return readers;
}

/** RHS text of the assignment starting at `start`, to its `;`. */
function statementRhs(text: string, start: number): string {
  let depth = 0;
  let quote = '';
  let i = start;
  while (i < text.length) {
    const ch = text[i] ?? '';
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = '';
    } else if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (depth === 0) break;
      depth -= 1;
    } else if (ch === ';' && depth === 0) break;
    i += 1;
  }
  return text.slice(start, i).trim();
}

/** True when the expression splits into parsed pieces (not [index]). */
function hasUnindexedSplit(expr: string): boolean {
  for (const match of expr.matchAll(/\.split\s*\(/g)) {
    const openAt = (match.index ?? 0) + match[0].length - 1;
    if (!/^\s*\[/.test(expr.slice(callEnd(expr, openAt)))) return true;
  }
  return false;
}

/**
 * String-preserving derivation shape: the source identifier is the
 * receiver/operand (`src.trim()`, `src + src`, `${src}`, `[src].join()`
 * ), not merely an argument to a parser/audit/converter
 * (`sqlStatements(migration)`, `auditDbSources(sources)`,
 * `convertDwgToDxf(bytes)` assert parsed/behavioural results).
 */
function stringPreserving(expr: string, ids: Set<string>): boolean {
  const bare = expr.trim().replace(/^await\s+/, '').replace(/^\((?=[A-Za-z_$`'"])/, '');
  const first = new RegExp(`^(${IDENT})\\b`).exec(bare)?.[1];
  if (first && ids.has(first)) return true;
  if (bare.startsWith('`')) {
    return [...bare.matchAll(new RegExp(IDENT, 'g'))].some((match) => ids.has(match[0]));
  }
  if (bare.startsWith('[') && /\.join\s*\(/.test(bare)) {
    return [...bare.matchAll(new RegExp(IDENT, 'g'))].some((match) => ids.has(match[0]));
  }
  if (/^['"]/.test(bare) && bare.includes('+')) {
    return [...bare.matchAll(new RegExp(IDENT, 'g'))].some((match) => ids.has(match[0]));
  }
  return false;
}

interface SourceBindings {
  ids: Set<string>;
  searchIds: Set<string>;
}

/** Identifiers bound to source text / source search results. */
function sourceIdentifiers(text: string, readers: Set<string>): SourceBindings {
  const ids = new Set<string>();
  const searchIds = new Set<string>();
  const known = [...readers].join('|');
  const readerCall = new RegExp(`^(?:await\\s+)?(?:${IDENT}\\.)?(?:${known})\\s*\\(`);
  const bunText = /^Bun\.file\s*\(/;
  const bindings: { name: string; rhs: string }[] = [];
  for (const match of text.matchAll(
    new RegExp(`(?:const|let|var)\\s+(${IDENT})\\s*(?::[^=;]+)?=\\s*`, 'g'),
  )) {
    if (match[1]) {
      bindings.push({
        name: match[1],
        rhs: statementRhs(text, (match.index ?? 0) + match[0].length),
      });
    }
  }
  // Reassignment: text = read('a.ts');
  for (const match of text.matchAll(new RegExp(`^\\s*(${IDENT})\\s*=(?!=)\\s*`, 'gm'))) {
    if (match[1]) {
      bindings.push({
        name: match[1],
        rhs: statementRhs(text, (match.index ?? 0) + match[0].length),
      });
    }
  }
  // Iterate so derived bindings resolve through earlier ones.
  let grew = true;
  while (grew) {
    grew = false;
    const add = (set: Set<string>, name: string) => {
      if (!set.has(name)) {
        set.add(name);
        grew = true;
      }
    };
    for (const { name, rhs } of bindings) {
      if (ids.has(name) || searchIds.has(name)) continue;
      const reader = readerCall.exec(rhs);
      if (reader) {
        // const css = read('index.css'); a `.split(...)` chain is
        // parsed lines unless one element is taken back out. A raw
        // readFile/readFileSync with no encoding binds bytes (a
        // binary fixture), not source text, unless decoded inline.
        const args = rhs.slice(reader[0].length, callEnd(rhs, reader[0].length - 1) - 1);
        const rest = rhs.slice(callEnd(rhs, reader[0].length - 1));
        const rawBytes =
          /\breadFile(?:Sync)?\s*\($/.test(reader[0]) &&
          !/utf-?8|encoding/.test(args) &&
          !/^\.toString\s*\(/.test(rest);
        if (!rawBytes && !hasUnindexedSplit(rest)) add(ids, name);
        continue;
      }
      const bun = bunText.exec(rhs.replace(/^await\s+/, ''));
      if (bun) {
        const bare = rhs.replace(/^await\s+/, '');
        const rest = bare.slice(callEnd(bare, bun[0].length - 1));
        if (/^\.text\s*\(/.test(rest)) add(ids, name);
        continue;
      }
      // const joined = [read('a'), read('b')].join('\n');
      if (rhs.startsWith('[') && new RegExp(`(?:${known})\\s*\\(`).test(rhs)) {
        add(ids, name);
        continue;
      }
      const referenced = [...rhs.matchAll(new RegExp(IDENT, 'g'))]
        .map((match) => match[0])
        .filter((id) => ids.has(id));
      if (referenced.length === 0 || !stringPreserving(rhs, ids)) continue;
      // Parsed structure (split/map/filter chains, scanner gates
      // filtering files by their text) is not source text;
      // string-preserving derivation (src + src, src.trim(),
      // src.split('\n')[0]) still is.
      if (
        hasUnindexedSplit(rhs) ||
        /\.(?:map|filter|flatMap|reduce|forEach|some|every|find)\s*\(/.test(rhs)
      ) {
        continue;
      }
      // const at = src.indexOf('needle'); const has = src.includes('x');
      // The search receiver is the source identifier itself, so a
      // scanner callback reading files never becomes a search binding.
      if (
        referenced.some((id) =>
          new RegExp(
            `^${id.replace(/\$/g, '\\$')}(?:\\.\\w+\\([^)]*\\))*\\.(?:${SEARCH_METHODS})\\s*\\(`,
          ).test(rhs),
        )
      ) {
        add(searchIds, name);
        continue;
      }
      add(ids, name);
    }
  }
  return { ids, searchIds };
}

/** Classify one test file's source-text assertions. */
export function auditSourcePins(path: string, text: string): SourcePinFile {
  const readers = sourceReaders(text);
  const { ids, searchIds } = sourceIdentifiers(text, readers);
  const known = [...readers].join('|');
  let snippetPins = 0;
  for (const match of text.matchAll(/\bexpect\s*\(/g)) {
    const openAt = (match.index ?? 0) + match[0].length - 1;
    const end = callEnd(text, openAt);
    const arg = text.slice(openAt + 1, end - 1).trim();
    const matcher = /^\s*\.(?:not\.)?([A-Za-z_$][\w$]*)\s*\(/.exec(text.slice(end))?.[1];
    if (!matcher) continue;
    const snippetMatcher = matcher === 'toContain' || matcher === 'toMatch';
    const exactMatcher = matcher === 'toBe' || matcher === 'toEqual' || matcher === 'toStrictEqual';
    if (searchIds.has(arg)) {
      snippetPins++;
      continue;
    }
    if (ids.has(arg)) {
      if (snippetMatcher || exactMatcher) snippetPins++;
      continue;
    }
    // Method form: expect(src.includes('x')).toBe(true),
    // expect(src.split('\n')[0]).toBe('// header').
    const method = new RegExp(`^(${IDENT})\\.(?:${SEARCH_METHODS})\\s*\\(`).exec(arg);
    if (method?.[1] && ids.has(method[1])) {
      snippetPins++;
      continue;
    }
    const split = new RegExp(`^(${IDENT})\\.split\\s*\\(`).exec(arg);
    if (
      split?.[1] &&
      ids.has(split[1]) &&
      /^\s*\[/.test(arg.slice(callEnd(arg, split[0].length - 1)))
    ) {
      snippetPins++;
      continue;
    }
    // Direct reader form: expect(read('a.ts')).toContain('...'),
    // expect(fs.readFileSync('a.ts', 'utf8')).toMatch(/x/),
    // expect(await Bun.file(url).text()).toContain('...'). The
    // reader call is scanned with balanced parens (string-aware)
    // so a behavioural expect(readFileSync(f)).toBe(...) followed
    // later by an unrelated toContain never counts as one pin, and
    // a direct exact readback stays behavioural.
    const direct = new RegExp(`^(?:await\\s+)?(?:${IDENT}\\.)?(?:${known})\\s*\\(`).exec(arg);
    const bun = /^(?:await\s+)?Bun\.file\s*\(/.exec(arg);
    if (direct || bun) {
      const call = (direct ?? bun) as RegExpExecArray;
      let rest = arg.slice(callEnd(arg, call[0].length - 1)).trim();
      if (bun) {
        if (!/^\.text\s*\(/.test(rest)) continue;
        rest = rest.slice(callEnd(rest, rest.indexOf('('))).trim();
      }
      if (
        rest === '' &&
        snippetMatcher
      ) {
        snippetPins++;
      } else if (new RegExp(`^\\.(?:${SEARCH_METHODS})\\s*\\(`).test(rest)) {
        snippetPins++;
      } else if (/^\.split\s*\(/.test(rest)) {
        const afterSplit = rest.slice(callEnd(rest, rest.indexOf('(')));
        if (/^\s*\[/.test(afterSplit)) snippetPins++;
      }
      continue;
    }
    // Derived expression: expect(src.trim()).toContain('...').
    // A parser wrapping the source (tsStructure(src).identifiers)
    // asserts parsed structure, not a snippet.
    if (snippetMatcher && !hasUnindexedSplit(arg) && stringPreserving(arg, ids)) {
      snippetPins++;
    }
  }
  const readsSource = /readFileSync|readFile|readSourceWithParts|globSync|readdirSync/.test(text);
  const scannerGate =
    readsSource && /expect\(\s*(?:offenders|violations)\s*\)\.toEqual\(\[\]\)/.test(text);
  return { path, snippetPins, absenceAssertions: countAbsenceAssertions(text), scannerGate };
}

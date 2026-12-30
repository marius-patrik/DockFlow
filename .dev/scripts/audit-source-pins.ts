import { countAbsenceAssertions } from './count-absence-assertions';
import { IDENT, type SourcePinFile } from './source-pin-audit';
import { callEnd } from './source-pin-audit-call-end';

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
        `(?:const|let|var)\\s+(${IDENT})\\s*(?::[^=]+)?=\\s*(?:async\\s+)?(?:\\([^)]*\\)|${IDENT})\\s*(?::[^=]+)?=>\\s*(?:\\{[^}]*?return\\s+)?(?:await\\s+)?(?:${IDENT}\\.)?(?:${known})\\s*\\(`,
        'g',
      ),
      new RegExp(
        `(?:async\\s+)?function\\s+(${IDENT})\\s*\\([^)]*\\)[^{]*\\{[^}]*?return\\s+(?:await\\s+)?(?:${IDENT}\\.)?(?:${known})\\s*\\(`,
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

/** Identifiers bound to source text in one test file. */
function sourceIdentifiers(text: string, readers: Set<string>): Set<string> {
  const ids = new Set<string>();
  const known = [...readers].join('|');
  // const css = read('index.css');  const joined = [read('a'), read('b')].join('\n');
  // const text = await readFile('a.ts', 'utf8');
  // const text = await Bun.file('a.ts').text();
  // A `.split(...)` binding is parsed lines, not source text:
  // expect(lines).toContain('> exact line') asserts an exact element.
  const readCall = `(?:await\\s+)?(?:(?:${IDENT}\\.)?(?:${known})\\s*\\(|Bun\\.file\\s*\\()`;
  for (const match of text.matchAll(
    new RegExp(`(?:const|let|var)\\s+(${IDENT})\\s*(?::[^=;]+)?=\\s*(?:\\[\\s*)?${readCall}`, 'g'),
  )) {
    const openAt = (match.index ?? 0) + match[0].length - 1;
    if (/^\s*\.split\s*\(/.test(text.slice(callEnd(text, openAt)))) continue;
    // Bun.file(...).json()/.exists() is parsed data, not source text;
    // only .text() binds source.
    if (match[0].includes('Bun.file') && !/^\.text\s*\(/.test(text.slice(callEnd(text, openAt)))) {
      continue;
    }
    if (match[1]) ids.add(match[1]);
  }
  // Reassignment: text = read('a.ts');
  for (const match of text.matchAll(new RegExp(`^\\s*(${IDENT})\\s*=\\s*${readCall}`, 'gm'))) {
    if (match[1]) ids.add(match[1]);
  }
  // Derived source text, iterated: concat/template of a source
  // identifier, and string transforms that keep it source text
  // (replace/slice/substring/trim/toString). Split/map/join over a
  // source identifier is parsed structure and deliberately absent:
  // `statements.join(...)` and `rules.map(...).join(...)` are output.
  let grew = true;
  while (grew) {
    grew = false;
    if (ids.size === 0) break;
    const knownIds = [...ids].join('|');
    const patterns = [
      new RegExp(
        `(?:const|let|var)\\s+(${IDENT})\\s*(?::[^=;]+)?=\\s*(?:${knownIds})\\s*(?:\\+|\\.(?:replace|replaceAll|slice|substring|trim|toString)\\s*\\()`,
        'g',
      ),
      new RegExp(
        '(?:const|let|var)\\s+(' +
          IDENT +
          ')\\s*(?::[^=;]+)?=\\s*`[^`]*\\$\\{(?:' +
          knownIds +
          ')\\}',
        'g',
      ),
    ];
    for (const pattern of patterns) {
      for (const match of text.matchAll(pattern)) {
        // A transform chain that continues into split/map is parsed
        // structure (statements, lines), not derived source text.
        const rhs = text.slice(match.index, text.indexOf(';', match.index));
        if (/\.(?:split|map)\s*\(/.test(rhs)) continue;
        if (match[1] && !ids.has(match[1])) {
          ids.add(match[1]);
          grew = true;
        }
      }
    }
  }
  return ids;
}

/** Identifiers bound to a source-text search result (indexOf etc.). */
function searchIdentifiers(text: string, ids: Set<string>): Set<string> {
  const found = new Set<string>();
  if (ids.size === 0) return found;
  const knownIds = [...ids].join('|');
  for (const match of text.matchAll(
    new RegExp(
      `(?:const|let|var)\\s+(${IDENT})\\s*(?::[^=;]+)?=\\s*(?:${knownIds})\\.(?:indexOf|search|includes|startsWith|endsWith)\\s*\\(`,
      'g',
    ),
  )) {
    if (match[1]) found.add(match[1]);
  }
  return found;
}

/** Classify one test file's source-text assertions. */
export function auditSourcePins(path: string, text: string): SourcePinFile {
  const readers = sourceReaders(text);
  const ids = sourceIdentifiers(text, readers);
  const searchIds = searchIdentifiers(text, ids);
  let snippetPins = 0;
  const knownIds = [...ids].join('|');
  if (ids.size > 0) {
    // expect(src).toContain/toMatch/toBe/toEqual/toStrictEqual(...)
    for (const match of text.matchAll(
      new RegExp(
        `expect\\(\\s*(${knownIds})\\s*\\)\\s*\\.(?:not\\.)?(?:toContain|toMatch|toBe|toEqual|toStrictEqual)\\s*\\(`,
        'g',
      ),
    )) {
      void match;
      snippetPins++;
    }
    // Method form: expect(src.includes('x')).toBe(true),
    // expect(src.indexOf('a')).toBeLessThan(src.indexOf('b')),
    // expect(src.match(/re/)).toHaveLength(1), first-line pins
    // expect(src.split('\n')[0]).toBe('...').
    for (const match of text.matchAll(
      new RegExp(
        `expect\\(\\s*(?:${knownIds})\\.(?:includes|startsWith|endsWith|indexOf|search|match)\\s*\\(`,
        'g',
      ),
    )) {
      void match;
      snippetPins++;
    }
    for (const match of text.matchAll(
      new RegExp(`expect\\(\\s*(?:${knownIds})\\.split\\s*\\([^)]*\\)\\s*\\[`, 'g'),
    )) {
      void match;
      snippetPins++;
    }
  }
  // Intermediate search binding: const at = src.indexOf('x');
  // expect(at).toBeGreaterThan(-1) / expect(at).toBe(true) etc.
  if (searchIds.size > 0) {
    const knownSearch = [...searchIds].join('|');
    for (const match of text.matchAll(
      new RegExp(
        `expect\\(\\s*(?:${knownSearch})\\s*\\)\\s*\\.(?:not\\.)?(?:toBe|toEqual|toBeGreaterThan|toBeGreaterThanOrEqual|toBeLessThan|toBeLessThanOrEqual)\\s*\\(`,
        'g',
      ),
    )) {
      void match;
      snippetPins++;
    }
  }
  // Direct form: expect(read('a.ts')).toContain('...') — including
  // the negative form, which pins spelling just as hard. The reader
  // call is scanned with balanced parens (string-aware) so a
  // behavioural expect(readFileSync(f)).toBe(...) followed later by
  // an unrelated toContain never counts as one pin. Exact-text
  // direct assertions count only when the read path names a source
  // file; reading back a written output file is behaviour.
  const known = [...readers].join('|');
  for (const match of text.matchAll(
    new RegExp(`expect\\(\\s*(?:await\\s+)?(?:${IDENT}\\.)?(?:${known})\\s*\\(`, 'g'),
  )) {
    const openAt = (match.index ?? 0) + match[0].length - 1;
    const rest = text.slice(callEnd(text, openAt));
    if (/^\s*\)\s*\.(?:not\.)?(?:toContain|toMatch)\s*\(/.test(rest)) snippetPins++;
    else if (
      /^\s*\)\s*\.(?:not\.)?(?:toBe|toEqual|toStrictEqual)\s*\(/.test(rest) &&
      /\/[^'"`]*\.(?:ts|tsx|css|md|sql|yaml|yml|toml)['"`]/.test(
        text.slice(match.index, callEnd(text, openAt)),
      )
    ) {
      snippetPins++;
    } else if (/^\s*\.(?:includes|startsWith|endsWith|indexOf|search|match)\s*\(/.test(rest)) {
      snippetPins++;
    }
  }
  const readsSource = /readFileSync|readSourceWithParts|globSync|readdirSync/.test(text);
  const scannerGate =
    readsSource && /expect\(\s*(?:offenders|violations)\s*\)\.toEqual\(\[\]\)/.test(text);
  return { path, snippetPins, absenceAssertions: countAbsenceAssertions(text), scannerGate };
}


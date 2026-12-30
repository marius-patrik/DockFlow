import { countAbsenceAssertions } from './count-absence-assertions';
import { IDENT, type SourcePinFile } from './source-pin-audit';
import { callEnd } from './source-pin-audit-call-end';

/** Names that return source text in one test file, helpers included. */
function sourceReaders(text: string): Set<string> {
  const readers = new Set(['readFileSync', 'readSourceWithParts']);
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
        `(?:const|let|var)\\s+(${IDENT})\\s*(?::[^=]+)?=\\s*(?:\\([^)]*\\)|${IDENT})\\s*(?::[^=]+)?=>\\s*\\{?\\s*(?:return\\s+)?(?:${known})\\s*\\(`,
        'g',
      ),
      new RegExp(
        `function\\s+(${IDENT})\\s*\\([^)]*\\)[^{]*\\{\\s*return\\s+(?:${known})\\s*\\(`,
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
  // A `.split(...)` binding is parsed lines, not source text:
  // expect(lines).toContain('> exact line') asserts an exact element.
  for (const match of text.matchAll(
    new RegExp(
      `(?:const|let|var)\\s+(${IDENT})\\s*(?::[^=;]+)?=\\s*(?:\\[\\s*)?(?:${known})\\s*\\(`,
      'g',
    ),
  )) {
    const openAt = (match.index ?? 0) + match[0].length - 1;
    if (/^\.split\s*\(/.test(text.slice(callEnd(text, openAt)))) continue;
    if (match[1]) ids.add(match[1]);
  }
  // Reassignment: text = read('a.ts');
  for (const match of text.matchAll(
    new RegExp(`^\\s*(${IDENT})\\s*=\\s*(?:${known})\\s*\\(`, 'gm'),
  )) {
    if (match[1]) ids.add(match[1]);
  }
  return ids;
}

/** Classify one test file's source-text assertions. */
export function auditSourcePins(path: string, text: string): SourcePinFile {
  const readers = sourceReaders(text);
  const ids = sourceIdentifiers(text, readers);
  let snippetPins = 0;
  for (const match of text.matchAll(
    new RegExp(`expect\\(\\s*(${IDENT})\\s*\\)\\s*\\.(?:not\\.)?(?:toContain|toMatch)\\s*\\(`, 'g'),
  )) {
    if (match[1] && ids.has(match[1])) snippetPins++;
  }
  // Direct form: expect(read('a.ts')).toContain('...') — including
  // the negative form, which pins spelling just as hard. The reader
  // call is scanned with balanced parens (string-aware) so a
  // behavioural expect(readFileSync(f)).toBe(...) followed later by
  // an unrelated toContain never counts as one pin.
  const known = [...readers].join('|');
  for (const match of text.matchAll(new RegExp(`expect\\(\\s*(?:${known})\\s*\\(`, 'g'))) {
    const rest = text.slice(callEnd(text, (match.index ?? 0) + match[0].length - 1));
    if (/^\s*\)\s*\.(?:not\.)?(?:toContain|toMatch)\s*\(/.test(rest)) snippetPins++;
  }
  const readsSource = /readFileSync|readSourceWithParts|globSync|readdirSync/.test(text);
  const scannerGate =
    readsSource && /expect\(\s*(?:offenders|violations)\s*\)\.toEqual\(\[\]\)/.test(text);
  return { path, snippetPins, absenceAssertions: countAbsenceAssertions(text), scannerGate };
}

/** Source-snippet test pin audit (PLAN row 34).
 *
 * Two classes hide in source-reading unit tests and only one is the
 * problem:
 * - snippet pin: expect(<source text>).toContain('exact code') — pins
 *   implementation spelling, breaks on any refactor, proves nothing
 *   about behaviour. These get replaced by behavioural/registry/output
 *   tests or deleted, class by class.
 * - scanner gate: reads many source files, collects offenders and
 *   asserts the list is empty — a general rule enforced mechanically.
 *   These stay.
 * Behavioural assertions (expect(sql).toContain(...),
 * expect(errors.join('\n')).toContain(...)) are neither: the value
 * asserted on is real output, not file text. This audit classifies
 * every unit test file so the purge burns down by class with measured
 * counts. It only reports; it never edits tests.
 *
 * A pin is counted only when the asserted value is source text: an
 * identifier bound to a source read, or a direct source-read call.
 * Source reads are readFileSync / readSourceWithParts plus local
 * helpers wrapping them (`const read = (rel) => readFileSync(...)`,
 * the dominant form in this tree — a classifier that only knows the
 * raw calls misses most pins, and one that counts every toContain in
 * a file that reads anything counts behavioural assertions as pins).
 */

export interface SourcePinFile {
  path: string;
  snippetPins: number;
  scannerGate: boolean;
}

export interface SourcePinAudit {
  files: SourcePinFile[];
  totals: { files: number; filesWithPins: number; snippetPins: number; scannerGates: number };
}

const IDENT = '[A-Za-z_$][\\w$]*';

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

/** Index just past the balanced `)` closing the call whose `(` is
 * at `openAt`, string/template-aware. */
function callEnd(text: string, openAt: number): number {
  let depth = 1;
  let i = openAt + 1;
  let quote = '';
  while (i < text.length && depth > 0) {
    const ch = text[i] ?? '';
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = '';
    } else if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    i += 1;
  }
  return i;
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
  return { path, snippetPins, scannerGate };
}

/** Audit a set of test files, worst pin counts first. */
export function auditSourcePinFiles(files: { path: string; text: string }[]): SourcePinAudit {
  const audited = files
    .map((file) => auditSourcePins(file.path, file.text))
    .filter((file) => file.snippetPins > 0 || file.scannerGate)
    .sort((a, b) => b.snippetPins - a.snippetPins || a.path.localeCompare(b.path));
  return {
    files: audited,
    totals: {
      files: files.length,
      filesWithPins: audited.filter((file) => file.snippetPins > 0).length,
      snippetPins: audited.reduce((sum, file) => sum + file.snippetPins, 0),
      scannerGates: audited.filter((file) => file.scannerGate).length,
    },
  };
}

if (import.meta.main) {
  const { readdirSync, readFileSync } = await import('node:fs');
  const path = await import('node:path');
  const root = path.resolve(import.meta.dir, '../..');
  const dir = path.join(root, '.dev/tests/unit');
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.test.ts'))
    .sort()
    .map((name) => ({
      path: `.dev/tests/unit/${name}`,
      text: readFileSync(path.join(dir, name), 'utf8'),
    }));
  console.log(JSON.stringify(auditSourcePinFiles(files), null, 2));
}

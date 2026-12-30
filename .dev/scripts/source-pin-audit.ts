/** Source-snippet test pin audit (PLAN 34).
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
 *
 * Absence assertions are the sibling class: `.not.toContain(...)`,
 * `.not.toMatch(...)` and `.not.toHaveProperty(...)` assert mere
 * absence, where the rule is the exact
 * positive result (the set kept, the redacted output, the argv). Their
 * count is gated at zero: the scanner below strips string literals and
 * comments first, so classifier fixtures quoting the pattern as data
 * stay data, and only real assertions count.
 */

export interface SourcePinFile {
  path: string;
  snippetPins: number;
  absenceAssertions: number;
  scannerGate: boolean;
}

export interface SourcePinAudit {
  files: SourcePinFile[];
  totals: {
    files: number;
    filesWithPins: number;
    snippetPins: number;
    absenceAssertions: number;
    scannerGates: number;
  };
}

interface StripCursor {
  i: number;
  out: string;
}

/** Skip a // or /* comment starting at the cursor. */
function skipComment(text: string, cursor: StripCursor): void {
  if (text[cursor.i + 1] === '/') {
    while (cursor.i < text.length && text[cursor.i] !== '\n') cursor.i++;
    return;
  }
  cursor.i += 2;
  while (cursor.i < text.length && !(text[cursor.i] === '*' && text[cursor.i + 1] === '/')) {
    if (text[cursor.i] === '\n') cursor.out += '\n';
    cursor.i++;
  }
  cursor.i += 2;
}

/** Skip a single/double-quoted literal starting at the cursor. */
function skipQuoted(text: string, cursor: StripCursor): void {
  const quote = text[cursor.i] as string;
  cursor.i++;
  while (cursor.i < text.length && text[cursor.i] !== quote && text[cursor.i] !== '\n') {
    cursor.i += text[cursor.i] === '\\' ? 2 : 1;
  }
  cursor.i++;
  cursor.out += "''";
}

/**
 * Consume template-literal text from the cursor (just past the opening
 * backtick, or just past a substitution's closing brace). Returns true
 * when it stopped at a `${` substitution the caller must scan as code.
 */
function consumeTemplate(text: string, cursor: StripCursor): boolean {
  while (cursor.i < text.length && text[cursor.i] !== '`') {
    if (text[cursor.i] === '\\') cursor.i += 2;
    else if (text[cursor.i] === '$' && text[cursor.i + 1] === '{') {
      cursor.i += 2;
      return true;
    } else {
      if (text[cursor.i] === '\n') cursor.out += '\n';
      cursor.i++;
    }
  }
  if (text[cursor.i] === '`') cursor.i++;
  return false;
}

/**
 * True when a `/` at the cursor opens a regex literal rather than
 * division: the previous significant output token cannot end an
 * expression. Regex bodies may contain quotes/backticks that would
 * otherwise be misread as string/template starts and swallow the
 * rest of the file (the absence gate's blind spot, 2026-12-30).
 */
function regexAllowed(out: string): boolean {
  const prev = out.replace(/\s+$/, '');
  if (prev === '') return true;
  if (/(?:return|typeof|case|in|of|new|delete|void|instanceof|yield|await)$/.test(prev)) {
    return true;
  }
  return '(,=:[!&|?{};+-*%<>^~'.includes(prev.at(-1) as string);
}

/** Skip a regex literal starting at the cursor, flags included. */
function skipRegex(text: string, cursor: StripCursor): void {
  cursor.i++;
  let inClass = false;
  while (cursor.i < text.length && text[cursor.i] !== '\n') {
    const ch = text[cursor.i] as string;
    if (ch === '\\') cursor.i += 2;
    else if (ch === '[') {
      inClass = true;
      cursor.i++;
    } else if (ch === ']') {
      inClass = false;
      cursor.i++;
    } else if (ch === '/' && !inClass) {
      cursor.i++;
      break;
    } else cursor.i++;
  }
  while (cursor.i < text.length && /[a-z]/.test(text[cursor.i] as string)) cursor.i++;
  cursor.out += "''";
}

/**
 * Skip a comment/regex/quoted literal at the cursor. Returns 'template'
 * when a template substitution opened, true when a literal was skipped,
 * false when the cursor is ordinary code.
 */
function skipLiteral(text: string, cursor: StripCursor, substitutions: number[]): boolean {
  const ch = text[cursor.i] as string;
  const next = text[cursor.i + 1] ?? '';
  if (ch === '/' && (next === '/' || next === '*')) skipComment(text, cursor);
  else if (ch === '/' && regexAllowed(cursor.out)) skipRegex(text, cursor);
  else if (ch === "'" || ch === '"') skipQuoted(text, cursor);
  else if (ch === '`') {
    cursor.i++;
    cursor.out += "''";
    if (consumeTemplate(text, cursor)) substitutions.push(1);
  } else return false;
  return true;
}

/** Source text with string literals and comments blanked out. */
function stripStringsAndComments(text: string): string {
  const cursor: StripCursor = { i: 0, out: '' };
  // Brace depth inside each open template substitution.
  const substitutions: number[] = [];
  while (cursor.i < text.length) {
    const ch = text[cursor.i] as string;
    if (skipLiteral(text, cursor, substitutions)) {
      // literal blanked by skipLiteral
    } else if (ch === '{' && substitutions.length > 0) {
      substitutions[substitutions.length - 1] = (substitutions.at(-1) as number) + 1;
      cursor.out += ch;
      cursor.i++;
    } else if (ch === '}' && substitutions.length > 0) {
      substitutions[substitutions.length - 1] = (substitutions.at(-1) as number) - 1;
      cursor.i++;
      if (substitutions.at(-1) === 0) {
        substitutions.pop();
        if (consumeTemplate(text, cursor)) substitutions.push(1);
      } else {
        cursor.out += ch;
      }
    } else {
      cursor.out += ch;
      cursor.i++;
    }
  }
  return cursor.out;
}

/** Real absence assertions in one test file (fixtures stripped). */
export function countAbsenceAssertions(text: string): number {
  const code = stripStringsAndComments(text);
  return [...code.matchAll(/\.not\.(?:toContain|toMatch|toHaveProperty)\s*\(/g)].length;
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
  return { path, snippetPins, absenceAssertions: countAbsenceAssertions(text), scannerGate };
}

/** Audit a set of test files, worst pin counts first. */
export function auditSourcePinFiles(files: { path: string; text: string }[]): SourcePinAudit {
  const audited = files
    .map((file) => auditSourcePins(file.path, file.text))
    .filter((file) => file.snippetPins > 0 || file.absenceAssertions > 0 || file.scannerGate)
    .sort(
      (a, b) =>
        b.snippetPins - a.snippetPins ||
        b.absenceAssertions - a.absenceAssertions ||
        a.path.localeCompare(b.path),
    );
  return {
    files: audited,
    totals: {
      files: files.length,
      filesWithPins: audited.filter((file) => file.snippetPins > 0).length,
      snippetPins: audited.reduce((sum, file) => sum + file.snippetPins, 0),
      absenceAssertions: audited.reduce((sum, file) => sum + file.absenceAssertions, 0),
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
  const audit = auditSourcePinFiles(files);
  console.log(JSON.stringify(audit, null, 2));
  // Zero gate: absence assertions assert the exact positive result
  // instead (AGENTS.md, Tests prove what the app does).
  if (process.argv.includes('--gate') && audit.totals.absenceAssertions > 0) {
    console.error(
      `absence-assertion gate: ${audit.totals.absenceAssertions} absence assertion(s); assert the exact positive result`,
    );
    process.exit(1);
  }
}

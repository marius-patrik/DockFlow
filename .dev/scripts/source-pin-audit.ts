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
 * Row-3 audit (2026-12-30) closed the spelling variants of the same
 * defect: method-form pins (`expect(src.includes('x')).toBe(true)`,
 * `expect(src.indexOf('a')).toBeLessThan(src.indexOf('b'))`,
 * intermediate `const at = src.indexOf('x')` bindings), exact-text
 * pins (`expect(src).toBe('...')`, first-line `src.split('\n')[0]`),
 * derived source text (concat/template/replace/slice of a source
 * identifier, `[read(a), read(b)].join(...)`), and the other read
 * spellings (`readFile`, `fs.readFileSync`, `Bun.file(...).text()`,
 * block-bodied helpers). Parsed structure stays exempt: split/map/
 * join over parsed lines, selectors or statements is output, and a
 * direct read asserted exact is output-file behaviour unless the
 * path names a source file.
 *
 * Absence assertions are the sibling class: `.not.toContain(...)`,
 * `.not.toMatch(...)` and `.not.toHaveProperty(...)` assert mere
 * absence, where the rule is the exact
 * positive result (the set kept, the redacted output, the argv). Their
 * count is gated at zero: the scanner below strips string literals and
 * comments first, so classifier fixtures quoting the pattern as data
 * stay data, and only real assertions count.
 */

import { auditSourcePinFiles } from './audit-source-pin-files';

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

export interface StripCursor {
  i: number;
  out: string;
}

export const IDENT = '[A-Za-z_$][\\w$]*';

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

/** Source-snippet test pin audit (PLAN row 32).
 *
 * Rules audit 2026-12-29 counted 451+ source toContain/toMatch pins in
 * 76 unit-test files. Two classes hide in that count and only one is
 * the problem:
 * - snippet pin: expect(<source text>).toContain('exact code') — pins
 *   implementation spelling, breaks on any refactor, proves nothing
 *   about behaviour. These get replaced by behavioural/registry/output
 *   tests or deleted, class by class.
 * - scanner gate: reads many source files, collects offenders and
 *   asserts the list is empty — a general rule enforced mechanically.
 *   These stay.
 * This audit classifies every unit test file so the purge can burn
 * down by class with measured counts instead of anecdotes. It only
 * reports; it never edits tests.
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

/** Identifiers bound to source text in one test file. */
function sourceIdentifiers(text: string): Set<string> {
  const ids = new Set<string>();
  for (const match of text.matchAll(
    /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:readFileSync|readSourceWithParts)\s*\(/g,
  )) {
    if (match[1]) ids.add(match[1]);
  }
  return ids;
}

/** Classify one test file's source-text assertions. */
export function auditSourcePins(path: string, text: string): SourcePinFile {
  const ids = sourceIdentifiers(text);
  let snippetPins = 0;
  for (const match of text.matchAll(
    /expect\(\s*([A-Za-z_$][\w$]*)\s*\)\s*\.(?:toContain|toMatch)\s*\(/g,
  )) {
    if (match[1] && ids.has(match[1])) snippetPins++;
  }
  // Direct form: expect(readFileSync(...)).toContain('...')
  for (const _match of text.matchAll(
    /expect\(\s*(?:readFileSync|readSourceWithParts)\s*\([\s\S]*?\)\s*\)\s*\.(?:toContain|toMatch)\s*\(/g,
  )) {
    snippetPins++;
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

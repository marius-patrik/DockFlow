/** Catalogue length-floor audit (PLAN rows 4/35, #577).
 *
 * A catalogue floor is a unit test asserting a collection is at
 * least N long (`expect(tools.length).toBeGreaterThanOrEqual(60)`)
 * instead of asserting the exact ID set. It passes when entries are
 * swapped, duplicated or silently dropped above the floor, and it
 * says nothing about which entries exist. The replacement is the
 * exact sorted ID set plus uniqueness (and handler resolution where
 * entries dispatch).
 *
 * Structural definition, so the burn-down gate needs no judgement
 * per site: a numeric `length`/`size` floor whose effective minimum
 * is at least 3. Non-emptiness (`> 0`, `>= 1`) and pair checks
 * (`> 1`, `>= 2`) are behavioural shape assertions, not catalogue
 * floors, and variable thresholds (`> other.length`) assert a
 * relationship between two real outputs. String-length floors with
 * a minimum of 3+ are counted too: they are the same defect class
 * (a floor where the exact value or a named property belongs), and
 * counting the superset keeps the gate mechanical.
 *
 * Row-4 audit (2026-12-30) closed the spelling variants: boolean
 * form (`expect(tools.length >= 60).toBe(true)`, reversed
 * `expect(60 <= tools.length)`), intermediate bindings
 * (`const n = tools.length; expect(n).toBeGreaterThanOrEqual(60)`,
 * `const { length } = tools`), and threshold spellings that hide
 * the number (in-file numeric constants `MIN_TOOLS = 60`,
 * ALL-CAPS constant names, arithmetic `50 + 10` / `60 * 2` /
 * parenthesised `(60)`). A threshold naming another collection's
 * length stays a relationship assertion, not a floor.
 */

export interface CatalogueFloorFile {
  path: string;
  floors: number;
}

export interface CatalogueFloorAudit {
  files: CatalogueFloorFile[];
  totals: { files: number; filesWithFloors: number; floors: number };
}

const IDENT = '[A-Za-z_$][\\w$]*';

/** In-file numeric constants: `const MIN_TOOLS = 60;` */
function numericConstants(text: string): Map<string, number> {
  const constants = new Map<string, number>();
  for (const match of text.matchAll(
    new RegExp(`(?:const|let|var)\\s+(${IDENT})\\s*(?::[^=;]+)?=\\s*(\\d[\\d_]*)\\s*;`, 'g'),
  )) {
    if (match[1] && match[2]) constants.set(match[1], Number(match[2].replaceAll('_', '')));
  }
  return constants;
}

/**
 * Effective minimum of a threshold expression, or null when it is
 * not a numeric floor threshold (relationship to another output).
 * `strict` is `>` (minimum is threshold + 1), else `>=`.
 */
function effectiveMinimum(
  expression: string,
  strict: boolean,
  constants: Map<string, number>,
): number | null {
  const expr = expression.trim().replace(/,$/, '').trim();
  // Arithmetic over numeric literals: 50 + 10, 60 - 1, 30 * 2, (60).
  if (/^\(?\d[\d_]*\)?(?:\s*[-+*]\s*\(?\d[\d_]*\)?)*$/.test(expr)) {
    const parts = expr.replaceAll('_', '').split(/\s*([-+*])\s*/);
    let folded = Number((parts[0] ?? '0').replace(/[()]/g, ''));
    for (let i = 1; i + 1 < parts.length; i += 2) {
      const n = Number((parts[i + 1] ?? '0').replace(/[()]/g, ''));
      if (parts[i] === '+') folded += n;
      else if (parts[i] === '-') folded -= n;
      else if (parts[i] === '*') folded *= n;
    }
    return folded + (strict ? 1 : 0);
  }
  // Named constant: resolved in-file, or ALL-CAPS by convention.
  if (new RegExp(`^${IDENT}$`).test(expr)) {
    const resolved = constants.get(expr);
    if (resolved !== undefined) return resolved + (strict ? 1 : 0);
    if (/^[A-Z][A-Z0-9_]*$/.test(expr)) return Number.POSITIVE_INFINITY;
    return null;
  }
  return null;
}

/** Identifiers bound to a collection length/size in one test file. */
function lengthIdentifiers(text: string): Set<string> {
  const ids = new Set<string>();
  for (const match of text.matchAll(
    new RegExp(
      `(?:const|let|var)\\s+(${IDENT})\\s*(?::[^=;]+)?=\\s*${IDENT}(?:\\.${IDENT}|\\[[^\\]]*\\])*\\.(?:length|size)\\s*;`,
      'g',
    ),
  )) {
    if (match[1]) ids.add(match[1]);
  }
  // const { length } = tools;  const { length: count } = tools;
  for (const match of text.matchAll(
    new RegExp(
      `(?:const|let|var)\\s*\\{\\s*(?:length|size)(?:\\s*:\\s*(${IDENT}))?\\s*\\}\\s*=`,
      'g',
    ),
  )) {
    ids.add(match[1] ?? 'length');
  }
  return ids;
}

/** Count catalogue floors in one test file's text. */
function countFloors(text: string): number {
  const constants = numericConstants(text);
  let floors = 0;
  const counted = (expression: string, strict: boolean) => {
    const minimum = effectiveMinimum(expression, strict, constants);
    if (minimum !== null && minimum >= 3) floors++;
  };
  // Direct: expect(x.length).toBeGreaterThan(OrEqual)?(<threshold>)
  for (const match of text.matchAll(
    /\.(?:length|size)\)\s*\.toBeGreaterThan(OrEqual)?\(\s*([^)]*?)\)/g,
  )) {
    counted(match[2] ?? '', !match[1]);
  }
  // Intermediate: const n = x.length; expect(n).toBeGreaterThan...(60)
  const lengthIds = lengthIdentifiers(text);
  if (lengthIds.size > 0) {
    const known = [...lengthIds].join('|');
    for (const match of text.matchAll(
      new RegExp(
        `expect\\(\\s*(?:${known})\\s*\\)\\s*\\.toBeGreaterThan(OrEqual)?\\(\\s*([^)]*?)\\)`,
        'g',
      ),
    )) {
      counted(match[2] ?? '', !match[1]);
    }
    // Boolean intermediate: expect(n >= 60).toBe(true)
    for (const match of text.matchAll(
      new RegExp(`expect\\(\\s*(?:${known})\\s*(>=|>)\\s*([^)]*?)\\)\\s*\\.toBe\\(true\\)`, 'g'),
    )) {
      counted(match[2] ?? '', match[1] === '>');
    }
  }
  // Boolean direct: expect(x.length >= 60).toBe(true)
  for (const match of text.matchAll(
    new RegExp(
      `expect\\(\\s*${IDENT}(?:\\.${IDENT}|\\[[^\\]]*\\])*\\.(?:length|size)\\s*(>=|>)\\s*([^)]*?)\\)\\s*\\.toBe\\(true\\)`,
      'g',
    ),
  )) {
    counted(match[2] ?? '', match[1] === '>');
  }
  // Reversed boolean: expect(60 <= x.length).toBe(true)
  for (const match of text.matchAll(
    new RegExp(
      `expect\\(\\s*([^<>=)]*?)\\s*(<=|<)\\s*${IDENT}(?:\\.${IDENT}|\\[[^\\]]*\\])*\\.(?:length|size)\\s*\\)\\s*\\.toBe\\(true\\)`,
      'g',
    ),
  )) {
    counted(match[1] ?? '', match[2] === '<');
  }
  return floors;
}

/** Audit a set of test files, worst floor counts first. */
export function auditCatalogueFloors(files: { path: string; text: string }[]): CatalogueFloorAudit {
  const audited = files
    .map((file) => ({ path: file.path, floors: countFloors(file.text) }))
    .filter((file) => file.floors > 0)
    .sort((a, b) => b.floors - a.floors || a.path.localeCompare(b.path));
  return {
    files: audited,
    totals: {
      files: files.length,
      filesWithFloors: audited.length,
      floors: audited.reduce((sum, file) => sum + file.floors, 0),
    },
  };
}

if (import.meta.main) {
  const { readdirSync, readFileSync } = await import('node:fs');
  const path = await import('node:path');
  const root = path.resolve(import.meta.dir, '../..');
  const dirs = ['.dev/tests/unit', '.dev/tests/acceptance'];
  const files = dirs.flatMap((dir) =>
    readdirSync(path.join(root, dir))
      .filter((name) => name.endsWith('.test.ts'))
      .sort()
      .map((name) => ({
        path: `${dir}/${name}`,
        text: readFileSync(path.join(root, dir, name), 'utf8'),
      })),
  );
  console.log(JSON.stringify(auditCatalogueFloors(files), null, 2));
}

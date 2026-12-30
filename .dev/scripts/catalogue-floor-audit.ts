/** Catalogue length-floor audit (PLAN row 35).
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
 */

export interface CatalogueFloorFile {
  path: string;
  floors: number;
}

export interface CatalogueFloorAudit {
  files: CatalogueFloorFile[];
  totals: { files: number; filesWithFloors: number; floors: number };
}

const FLOOR =
  /\.(?:length|size)\)\s*\.toBeGreaterThan(OrEqual)?\(\s*(\d[\d_]*)\s*(?:-\s*(\d+))?\s*,?\s*\)/g;

/** Count catalogue floors in one test file's text. */
function countFloors(text: string): number {
  let floors = 0;
  for (const match of text.matchAll(FLOOR)) {
    const threshold = Number((match[2] ?? '0').replaceAll('_', '')) - Number(match[3] ?? '0');
    const effectiveMinimum = threshold + (match[1] ? 0 : 1);
    if (effectiveMinimum >= 3) floors++;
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
  const dir = path.join(root, '.dev/tests/unit');
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.test.ts'))
    .sort()
    .map((name) => ({
      path: `.dev/tests/unit/${name}`,
      text: readFileSync(path.join(dir, name), 'utf8'),
    }));
  console.log(JSON.stringify(auditCatalogueFloors(files), null, 2));
}

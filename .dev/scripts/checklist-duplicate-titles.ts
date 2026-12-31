/**
 * Duplicate checklist items hide real remaining work: a stale open copy
 * of an already-checked item (left by union merges) inflates the open
 * count and reads as not done, and a checked copy of an open item
 * overclaims. An item's identity is its title: the text before the
 * ` — ` status-annotation separator, with trailing parenthetical
 * status annotations (`(slice …)`, `(partial …)`, `(see …)`) stripped.
 * The stable req id carrier (`.dev/scripts/requirements-rows.ts`) is
 * stripped first, so unique ids never mask a duplicate title. Titles
 * therefore never contain ` — ` themselves (use `:`), and two
 * items in one file sharing a title are duplicates to merge, or
 * underspecified titles to disambiguate. Zero duplicates is the gate.
 *
 *   bun .dev/scripts/checklist-duplicate-titles.ts   # requirements/*.md
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export function checklistItemTitle(text: string): string {
  let title = (text.replace(/\s*<!-- req:[a-z0-9-]+ -->/g, '').split(' — ')[0] ?? '')
    .replace(/^\*\*P\d\*\* /, '')
    .trim();
  let previous: string;
  do {
    previous = title;
    title = title.replace(/\s*\((?:slice|partial|settings batch|see |§)[^)]*\)\s*$/i, '').trim();
  } while (title !== previous);
  return title.toLowerCase().replace(/\s+/g, ' ');
}

export function checklistDuplicateTitles(text: string): string[] {
  const seen = new Map<string, number>();
  for (const match of text.matchAll(/^- \[[ x]\] (?:\*\*P\d\*\* )?(.+)$/gm)) {
    const title = checklistItemTitle(match[1] ?? '');
    if (title) seen.set(title, (seen.get(title) ?? 0) + 1);
  }
  return [...seen.entries()].filter(([, count]) => count > 1).map(([title]) => title);
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const files = readdirSync(path.join(root, '.agents/requirements'))
    .filter((name) => name.endsWith('.md'))
    .map((name) => `.agents/requirements/${name}`)
    .sort();
  let failures = 0;
  for (const file of files) {
    const duplicates = checklistDuplicateTitles(readFileSync(path.join(root, file), 'utf8'));
    for (const title of duplicates) {
      console.error(`checklist-duplicates: FAIL ${file}: duplicate item "${title}"`);
      failures++;
    }
  }
  if (failures === 0)
    console.log(`checklist-duplicates: ok — no duplicate items in ${files.length} files`);
  process.exit(failures ? 1 : 0);
}

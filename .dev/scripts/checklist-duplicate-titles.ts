import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { checklistItemTitle } from './checklist-item-title';

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const files = readdirSync(path.join(root, '.agents/notes/requirements'))
    .filter((name) => name.endsWith('.md'))
    .map((name) => `.agents/notes/requirements/${name}`)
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

export function checklistDuplicateTitles(text: string): string[] {
  const seen = new Map<string, number>();
  for (const match of text.matchAll(/^- \[[ x]\] (?:\*\*P\d\*\* )?(.+)$/gm)) {
    const title = checklistItemTitle(match[1] ?? '');
    if (title) seen.set(title, (seen.get(title) ?? 0) + 1);
  }
  return [...seen.entries()].filter(([, count]) => count > 1).map(([title]) => title);
}

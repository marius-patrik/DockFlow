import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

describe('styling checklist', () => {
  test('no duplicate checklist items (checked/open fusion guard)', () => {
    const text = readFileSync(
      path.join(import.meta.dir, '../../../.agents/notes/requirements/styling-engine.md'),
      'utf8',
    );
    const titles = [...text.matchAll(/^- \[(?:x| )\] (.+)$/gm)].map((m) =>
      m[1]!.trim().toLowerCase(),
    );
    const seen = new Set<string>();
    const duplicates = titles.filter((t) => {
      if (seen.has(t)) return true;
      seen.add(t);
      return false;
    });
    expect(duplicates).toEqual([]);
    expect(titles.length).toBeGreaterThan(200);
  });
});

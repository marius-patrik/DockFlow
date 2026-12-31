import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { checklistDuplicateTitles } from '../../scripts/checklist-duplicate-titles';
import { checklistItemTitle } from '../../scripts/checklist-item-title';

describe('checklistDuplicateTitles', () => {
  test('catches a stale open copy of a checked item with a different annotation', () => {
    const text = [
      '- [ ] **P1** First-use coach marks for omnibar — partial: omnibar only',
      '- [x] **P1** First-use coach marks for omnibar (slice 4: all surfaces)',
      '- [ ] Something else entirely',
    ].join('\n');
    expect(checklistDuplicateTitles(text)).toEqual(['first-use coach marks for omnibar']);
  });

  test('unique req ids do not mask a duplicate title', () => {
    const text = [
      '- [ ] Same item <!-- req:demo-0001 -->',
      '- [x] Same item <!-- req:demo-0002 -->',
    ].join('\n');
    expect(checklistDuplicateTitles(text)).toEqual(['same item']);
  });

  test('distinct items sharing a prefix are not duplicates', () => {
    const text = '- [ ] **P0** Empty states teach\n- [x] **P0** Empty states recover\n';
    expect(checklistDuplicateTitles(text)).toEqual([]);
  });

  test('title strips priority marker and status annotations', () => {
    expect(checklistItemTitle('**P1** Reveal in OS file manager — partial: tab menu')).toBe(
      'reveal in os file manager',
    );
    expect(checklistItemTitle('Save queue as playlist (slice 31: FIFO)')).toBe(
      'save queue as playlist',
    );
  });

  test('real requirements checklists have no duplicate items', () => {
    const dir = path.resolve(import.meta.dir, '../../../.agents/requirements');
    const duplicates = readdirSync(dir)
      .filter((name) => name.endsWith('.md'))
      .flatMap((name) =>
        checklistDuplicateTitles(readFileSync(path.join(dir, name), 'utf8')).map(
          (title) => `${name}: ${title}`,
        ),
      );
    expect(duplicates).toEqual([]);
  }, 60_000);
});

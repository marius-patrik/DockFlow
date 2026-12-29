import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { checklistDuplicateTitles } from '../../scripts/checklist-duplicate-titles';

describe('checklistDuplicateTitles', () => {
  test('catches a stale open copy of a checked item, fused tail included', () => {
    const text = [
      '- [ ] **P1** First-use coach marks for omnibar, context menus, global',
      '  open with a one-line purpose + link to help.',
      '- [x] **P1** First-use coach marks for omnibar, context menus, global',
      '  toolbar, pinned placement — one at a time.',
      '- [ ] **P0** Something else entirely that is still open here now',
    ].join('\n');
    expect(checklistDuplicateTitles(text)).toEqual([
      'first use coach marks for omnibar context menus',
    ]);
  });

  test('distinct items sharing a short prefix are not duplicates', () => {
    const text = '- [ ] **P0** Empty states teach\n- [x] **P0** Empty states recover\n';
    expect(checklistDuplicateTitles(text)).toEqual([]);
  });

  test('real UX checklist has no duplicate items', () => {
    const root = path.resolve(import.meta.dir, '../../..');
    const text = readFileSync(path.join(root, '.agents/notes/UX-IMPROVEMENTS.md'), 'utf8');
    expect(checklistDuplicateTitles(text)).toEqual([]);
  });
});

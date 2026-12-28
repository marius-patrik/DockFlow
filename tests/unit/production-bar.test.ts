import { describe, expect, test } from 'bun:test';
import { parseChecklistSections } from '../../src/lib/measurement/parse-checklist-sections';
import { productionBarVerdict } from '../../src/lib/measurement/production-bar-verdict';

const COMPLETE = [
  '## 1. First run & onboarding\n- [x] a\n',
  '## 3. States\n- [x] a\n',
  '## 12. Data-loss prevention\n- [x] a\n',
  '## 8. Focus, keyboard\n- [x] a\n',
  '## 7. Colour, contrast\n- [x] a\n',
  '## 10. Performance perception\n- [x] a\n',
  '## 4. Microcopy & voice\n- [x] a\n',
  '## 19. i18n polish\n- [x] a\n',
  '## 16. Help, docs\n- [x] a\n',
  '## 14. Delight & craft\n- [x] a\n',
  '## 9. Motion\n- [x] a\n',
].join('\n');

describe('production bar', () => {
  test('a fully checked checklist meets every criterion', () => {
    const results = productionBarVerdict(parseChecklistSections(COMPLETE));
    expect(results).toHaveLength(8);
    expect(results.every((result) => result.met)).toBe(true);
  });

  test('open boxes report exact remaining counts per criterion', () => {
    const markdown = COMPLETE.replace(
      '## 3. States\n- [x] a',
      '## 3. States\n- [x] a\n- [ ] b\n- [ ] c',
    );
    const states = productionBarVerdict(parseChecklistSections(markdown)).find((result) =>
      result.name.includes('designed states'),
    );
    expect(states).toEqual({
      name: 'Every surface has designed states',
      met: false,
      open: 2,
      checked: 1,
    });
  });

  test('section parser counts checked and open boxes per heading', () => {
    expect(parseChecklistSections('## A\n- [x] 1\n- [ ] 2\n## B\n- [x] 3\n')).toEqual([
      { title: 'A', checked: 1, open: 1 },
      { title: 'B', checked: 1, open: 0 },
    ]);
  });
});

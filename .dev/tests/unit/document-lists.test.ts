import { describe, expect, test } from 'bun:test';
import { abstractNumXml } from '@dockflow/plugin-document/functions/abstract-num-xml';
import { applyNumberingValue } from '@dockflow/plugin-document/functions/apply-numbering-value';
import { levelMarker } from '@dockflow/plugin-document/functions/level-marker';
import {
  BUILTIN_LIST_STYLES,
  MULTILEVEL_GALLERY,
  numberDocumentBlocks,
} from '@dockflow/plugin-document/functions/lists';
import { normalizeMultilevel } from '@dockflow/plugin-document/functions/normalize-multilevel';
import { outlineNumber } from '@dockflow/plugin-document/functions/outline-number';
import { parseAbstractNumXml } from '@dockflow/plugin-document/functions/parse-abstract-num-xml';
import { promoteDemote } from '@dockflow/plugin-document/functions/promote-demote';
import { removeListStyle } from '@dockflow/plugin-document/functions/remove-list-style';
import { upsertListStyle } from '@dockflow/plugin-document/functions/upsert-list-style';

describe('document lists §15', () => {
  test('gallery 9 levels, legal zero-padded marker', () => {
    const legal = MULTILEVEL_GALLERY.find((g) => g.id === 'legal')!;
    expect(legal.levels).toHaveLength(9);
    expect(levelMarker(legal, [1, 2, 3])).toBe('01.02.03.');
    const headings = MULTILEVEL_GALLERY.find((g) => g.id === 'headings')!;
    expect(headings.levels[1]!.linkedStyle).toBe('Heading 2');
    expect(levelMarker(headings, [2, 1])).toBe('2.1.');
  });
  test('normalize junk, bullet picture/colour/font', () => {
    const def = normalizeMultilevel({
      levels: [
        {
          style: 'bullet',
          bullet: '★',
          bulletColour: '#ff0000',
          bulletFont: 'Wingdings',
          bulletSizePt: 14,
          pictureBullet: 'data:image/png;base64,x',
          indentCm: 99,
        },
      ],
    });
    expect(def.levels).toHaveLength(9);
    expect(def.levels[0]!.bulletColour).toBe('#ff0000');
    expect(def.levels[0]!.indentCm).toBe(10);
    expect(levelMarker(def, [1])).toBe('▣');
    expect(normalizeMultilevel(null).levels[0]!.style).toBe('decimal');
  });
  test('numbering value new/continue/set + promote/demote clamp', () => {
    expect(applyNumberingValue(5, { mode: 'continue' }).value).toBe(6);
    expect(applyNumberingValue(5, { mode: 'set', value: 42 }).value).toBe(42);
    expect(applyNumberingValue(5, {}).value).toBe(1);
    const items = [
      { text: 'a', level: 0 },
      { text: 'b', level: 8 },
    ];
    expect(promoteDemote(items, 0, -1)[0]!.level).toBe(0);
    expect(promoteDemote(items, 1, 1)[1]!.level).toBe(8);
    expect(promoteDemote(items, 0, 1)[0]!.level).toBe(1);
  });
  test('list styles CRUD, builtins protected', () => {
    const styles = upsertListStyle(BUILTIN_LIST_STYLES, {
      id: 'mine',
      name: 'Mine',
      builtin: true,
      def: MULTILEVEL_GALLERY[0]!,
    });
    expect(styles.find((s) => s.id === 'mine')?.builtin).toBe(false);
    expect(removeListStyle(styles, 'mine').some((s) => s.id === 'mine')).toBe(false);
    expect(removeListStyle(styles, 'legal').some((s) => s.id === 'legal')).toBe(true);
  });
  test('outline numbering + abstractNum round-trip with overrides', () => {
    expect(outlineNumber([{ level: 0 }, { level: 1 }, { level: 1 }, { level: 0 }])).toEqual([
      '1',
      '1.1',
      '1.2',
      '2',
    ]);
    expect(outlineNumber([{ level: 0 }, { level: 1 }], true)).toEqual(['01', '01.01']);
    const legal = MULTILEVEL_GALLERY[0]!;
    const xml = abstractNumXml(legal, 3, { 0: 5 });
    expect(xml).toContain('w:abstractNumId="3"');
    const back = parseAbstractNumXml(xml);
    expect(back.overrides).toEqual({ 0: 5 });
    expect(back.def.levels).toHaveLength(9);
    expect(back.def.name).toBe('Legal');
  });
  test('numbering pass: headings, chapter captions restart per chapter and label', () => {
    const results = numberDocumentBlocks([
      { kind: 'caption', label: 'Figure', includeChapter: true },
      { kind: 'heading', level: 0 },
      { kind: 'caption', label: 'Figure', includeChapter: true },
      { kind: 'caption', label: 'Figure', includeChapter: true },
      { kind: 'caption', label: 'Table', includeChapter: true, separator: '.' },
      { kind: 'heading', level: 1 },
      { kind: 'caption', label: 'Figure', includeChapter: true, chapterLevel: 1 },
      { kind: 'caption', label: 'Equation', style: 'lowerRoman' },
      { kind: 'caption', label: 'Equation', style: 'lowerRoman' },
      { kind: 'heading', level: 0 },
      { kind: 'caption', label: 'Figure', includeChapter: true },
      { kind: 'junk' },
    ]);
    expect(results.map((r) => [r.index, r.kind, r.number])).toEqual([
      [0, 'caption', '1'],
      [1, 'heading', '1'],
      [2, 'caption', '1-1'],
      [3, 'caption', '1-2'],
      [4, 'caption', '1.1'],
      [5, 'heading', '1.1'],
      [6, 'caption', '1.1-1'],
      [7, 'caption', 'i'],
      [8, 'caption', 'ii'],
      [9, 'heading', '2'],
      [10, 'caption', '2-1'],
    ]);
    expect(results[2]!.label).toBe('Figure');
  });
  test('numbering pass: table lists continue across cells, restart and continue options', () => {
    const cell = (...levels: number[]) => ({ items: levels.map((level) => ({ level })) });
    const results = numberDocumentBlocks([
      { kind: 'listItem', level: 0 },
      {
        kind: 'table',
        rows: [
          [cell(0, 1), cell(1)],
          [
            cell(0),
            {
              items: [
                { level: 0, restart: true },
                { level: 0, setValue: 7 },
              ],
            },
          ],
        ],
      },
      { kind: 'listItem', level: 0 },
      { kind: 'table', rows: [[cell(0)]] },
      { kind: 'table', continueNumbering: true, rows: [[cell(0)]] },
    ]);
    expect(results[0]!.number).toBe('1.');
    expect(results[1]!.markers).toEqual([
      [['1.', '1.1.'], ['1.2.']],
      [['2.'], ['1.', '7.']],
    ]);
    // Body list counters are untouched by the table between them.
    expect(results[2]!.number).toBe('2.');
    // A new table restarts; continueNumbering carries the path over.
    expect(results[3]!.markers).toEqual([[['1.']]]);
    expect(results[4]!.markers).toEqual([[['2.']]]);
  });
});

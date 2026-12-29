import { describe, expect, test } from 'bun:test';
import {
  abstractNumXml,
  applyNumberingValue,
  BUILTIN_LIST_STYLES,
  levelMarker,
  MULTILEVEL_GALLERY,
  normalizeMultilevel,
  outlineNumber,
  parseAbstractNumXml,
  promoteDemote,
  removeListStyle,
  upsertListStyle,
} from '../../../packages/client/src/lib/document/lists';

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
});

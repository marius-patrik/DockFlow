import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  arrangeAvailability,
  arrangeSelection,
} from '../../../plugins/vector/functions/illustrator/arrange-selection';
import {
  createDocument,
  defaultAppearance,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
const rect = (name: string, locked = false): VectorNode => ({
  kind: 'shape',
  id: `id-${name}`,
  name,
  shape: 'rect',
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  appearance: defaultAppearance(),
  visible: true,
  locked,
});

const docWith = (names: string[], locked: string[] = []) => {
  const doc = createDocument();
  doc.nodes = names.map((name) => rect(name, locked.includes(name)));
  return doc;
};
const names = (nodes: VectorNode[]) => nodes.map((node) => node.name);
const ids = (...selected: string[]) => selected.map((name) => `id-${name}`);

describe('illustrator arrange selection (§13 Object > Arrange)', () => {
  test('front/back move the whole selection as a block, relative order kept', () => {
    const doc = docWith(['A', 'B', 'C', 'D', 'E']);
    const front = arrangeSelection(doc, ids('B', 'D'), 'front');
    expect(names(front.document.nodes)).toEqual(['A', 'C', 'E', 'B', 'D']);
    expect(front.movedIds).toEqual(ids('B', 'D'));
    expect(front.unchangedIds).toEqual([]);
    // Input document is untouched.
    expect(names(doc.nodes)).toEqual(['A', 'B', 'C', 'D', 'E']);

    const back = arrangeSelection(doc, ids('B', 'D'), 'back');
    expect(names(back.document.nodes)).toEqual(['B', 'D', 'A', 'C', 'E']);
    expect(back.movedIds).toEqual(ids('B', 'D'));
  });

  test('selection input order does not change the result order', () => {
    const doc = docWith(['A', 'B', 'C', 'D']);
    expect(names(arrangeSelection(doc, ids('C', 'A'), 'front').document.nodes)).toEqual([
      'B',
      'D',
      'A',
      'C',
    ]);
  });

  test('forward/backward step one place; a contiguous block swaps as one', () => {
    const doc = docWith(['A', 'B', 'C', 'D', 'E']);
    expect(names(arrangeSelection(doc, ids('B', 'C'), 'forward').document.nodes)).toEqual([
      'A',
      'D',
      'B',
      'C',
      'E',
    ]);
    expect(names(arrangeSelection(doc, ids('B', 'C'), 'backward').document.nodes)).toEqual([
      'B',
      'C',
      'A',
      'D',
      'E',
    ]);
    // Separated selections each step past their own neighbour.
    expect(names(arrangeSelection(doc, ids('A', 'C'), 'forward').document.nodes)).toEqual([
      'B',
      'A',
      'D',
      'C',
      'E',
    ]);
    // Forward then backward returns the original stacking.
    const stepped = arrangeSelection(doc, ids('B', 'D'), 'forward').document;
    expect(names(arrangeSelection(stepped, ids('B', 'D'), 'backward').document.nodes)).toEqual([
      'A',
      'B',
      'C',
      'D',
      'E',
    ]);
  });

  test('already at the limit is an identity no-op with unchanged ids named', () => {
    const doc = docWith(['A', 'B', 'C']);
    const front = arrangeSelection(doc, ids('B', 'C'), 'front');
    expect(front.document).toBe(doc);
    expect(front.movedIds).toEqual([]);
    expect(front.unchangedIds).toEqual(ids('B', 'C'));
    const forward = arrangeSelection(doc, ids('C'), 'forward');
    expect(forward.document).toBe(doc);
    expect(forward.unchangedIds).toEqual(ids('C'));
  });

  test('unknown and duplicate ids are reported once; locked objects refuse by name', () => {
    const doc = docWith(['A', 'B', 'C', 'D'], ['C']);
    const result = arrangeSelection(doc, [...ids('B', 'C'), 'ghost', 'ghost'], 'front');
    expect(names(result.document.nodes)).toEqual(['A', 'C', 'D', 'B']);
    expect(result.movedIds).toEqual(ids('B'));
    expect(result.unknownIds).toEqual(['ghost']);
    expect(result.lockedIds).toEqual(ids('C'));

    const empty = arrangeSelection(doc, ['ghost'], 'back');
    expect(empty.document).toBe(doc);
    expect(empty.unknownIds).toEqual(['ghost']);
  });

  test('availability matches what each command would actually change', () => {
    const doc = docWith(['A', 'B', 'C', 'D'], ['D']);
    expect(arrangeAvailability(doc, ids('A', 'B'))).toMatchObject({
      front: true,
      forward: true,
      backward: false,
      back: false,
      selectedCount: 2,
    });
    // D is locked, so only C counts; C can still step past D.
    expect(arrangeAvailability(doc, ids('C', 'D'))).toMatchObject({
      front: true,
      forward: true,
      backward: true,
      back: true,
      selectedCount: 1,
      lockedIds: ids('D'),
    });
    expect(arrangeAvailability(docWith(['A', 'B', 'C']), ids('B', 'C'))).toMatchObject({
      front: false,
      forward: false,
      backward: true,
      back: true,
    });
    expect(arrangeAvailability(doc, [])).toMatchObject({
      front: false,
      forward: false,
      backward: false,
      back: false,
      selectedCount: 0,
    });
  });

  test('property: every direction is a permutation preserving selected order', () => {
    // Seeded LCG so failures replay exactly.
    let seed = 42;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let trial = 0; trial < 200; trial++) {
      const count = 1 + Math.floor(rand() * 9);
      const all = Array.from({ length: count }, (_, i) => `N${i}`);
      const selected = all.filter(() => rand() < 0.5);
      const doc = docWith(all);
      for (const direction of ['front', 'forward', 'backward', 'back'] as const) {
        const result = names(arrangeSelection(doc, ids(...selected), direction).document.nodes);
        expect([...result].sort()).toEqual([...all].sort());
        expect(result.filter((name) => selected.includes(name))).toEqual(selected);
        expect(result.filter((name) => !selected.includes(name))).toEqual(
          all.filter((name) => !selected.includes(name)),
        );
      }
    }
  });
});

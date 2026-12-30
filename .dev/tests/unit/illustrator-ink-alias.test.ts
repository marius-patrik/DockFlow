import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  createDocument,
  fillItem,
} from '../../../plugins/vector/functions/illustrator/model';
import { separations } from '../../../plugins/vector/functions/illustrator/prepress';
import { resolveInkAliases } from '../../../plugins/vector/functions/illustrator/resolve-ink-aliases';
describe('ink aliasing in separations (§8/§21)', () => {
  test('spot-to-spot alias merges plates, case/space-insensitive', () => {
    const result = resolveInkAliases(
      ['Brand Red C', 'Brand Red U', 'Brand Blue'],
      [{ from: ' brand red u ', to: 'BRAND RED C' }],
    );
    expect(result.issues).toEqual([]);
    expect(result.mapping).toEqual({
      'Brand Red C': 'Brand Red C',
      'Brand Red U': 'Brand Red C',
      'Brand Blue': 'Brand Blue',
    });
    expect(result.plates).toEqual([
      { name: 'Brand Red C', kind: 'spot', sources: ['Brand Red C', 'Brand Red U'] },
      { name: 'Brand Blue', kind: 'spot', sources: ['Brand Blue'] },
    ]);
  });

  test('chains resolve transitively onto a process plate, CMYK order first', () => {
    const result = resolveInkAliases(
      ['Spot A', 'Spot B', 'Spot C'],
      [
        { from: 'Spot A', to: 'Spot B' },
        { from: 'Spot B', to: 'magenta' },
        { from: 'Spot C', to: 'Cyan' },
      ],
    );
    expect(result.issues).toEqual([]);
    expect(result.mapping).toEqual({ 'Spot A': 'Magenta', 'Spot B': 'Magenta', 'Spot C': 'Cyan' });
    expect(result.plates).toEqual([
      { name: 'Cyan', kind: 'process', sources: ['Spot C'] },
      { name: 'Magenta', kind: 'process', sources: ['Spot A', 'Spot B'] },
    ]);
  });

  test('invalid aliases are named and ignored, ink keeps its own plate', () => {
    const result = resolveInkAliases(
      ['Spot A', 'Spot B'],
      [
        { from: '', to: 'Spot B' },
        { from: 'Cyan', to: 'Spot B' },
        { from: 'Nope', to: 'Spot B' },
        { from: 'Spot A', to: 'Nope' },
        { from: 'Spot A', to: 'spot a' },
        { from: 'Spot A', to: 'Spot B' },
        { from: 'Spot A', to: 'Black' },
      ],
    );
    expect(result.issues.map((i) => i.code)).toEqual([
      'empty-alias',
      'process-source',
      'unknown-source',
      'unknown-target',
      'self-alias',
      'duplicate-alias',
    ]);
    // First valid alias wins over the later duplicate.
    expect(result.mapping['Spot A']).toBe('Spot B');
    expect(result.mapping['Spot B']).toBe('Spot B');
  });

  test('a cycle is reported once and every member keeps its own plate', () => {
    const result = resolveInkAliases(
      ['Spot A', 'Spot B', 'Spot C'],
      [
        { from: 'Spot A', to: 'Spot B' },
        { from: 'Spot B', to: 'Spot A' },
        { from: 'Spot C', to: 'Spot A' },
      ],
    );
    expect(result.issues.map((i) => i.code)).toEqual(['alias-cycle']);
    expect(result.mapping).toEqual({ 'Spot A': 'Spot A', 'Spot B': 'Spot B', 'Spot C': 'Spot C' });
    expect(result.plates.map((p) => p.name)).toEqual(['Spot A', 'Spot B', 'Spot C']);
  });

  test('no aliases is the identity, duplicate spot names collapse', () => {
    const result = resolveInkAliases(['Spot A', 'spot a', ' Spot B ']);
    expect(result.issues).toEqual([]);
    expect(result.mapping).toEqual({ 'Spot A': 'Spot A', 'Spot B': 'Spot B' });
  });

  test('separations merge aliased spot plates and route process aliases', () => {
    const doc = createDocument('Alias fixture');
    doc.swatches.push(
      { id: 'red-c', name: 'Brand Red C', color: '#da291c', kind: 'spot', global: true },
      { id: 'red-u', name: 'Brand Red U', color: '#e03c31', kind: 'spot', global: true },
      { id: 'blue', name: 'Brand Blue', color: '#0057b8', kind: 'spot', global: true },
    );
    const box = (id: string, swatchId: string, color: string, x: number) => ({
      kind: 'shape' as const,
      id,
      name: id,
      shape: 'rect' as const,
      x,
      y: 0,
      width: 100,
      height: 100,
      appearance: {
        items: [fillItem({ type: 'solid' as const, color, swatchId })],
        opacity: 1,
      },
      visible: true,
      locked: false,
    });
    doc.nodes = [
      box('a', 'red-c', '#da291c', 0),
      box('b', 'red-u', '#e03c31', 120),
      box('c', 'blue', '#0057b8', 240),
    ];

    const sep = separations(doc, {
      inkAliases: [
        { from: 'Brand Red U', to: 'Brand Red C' },
        { from: 'Brand Blue', to: 'Cyan' },
        { from: 'Brand Blue', to: 'Black' },
      ],
    });
    expect(sep.spotNames).toEqual(['Brand Red C']);
    const red = sep.plates.find((p) => p.name === 'Brand Red C');
    expect(red?.kind).toBe('spot');
    expect(red?.objects).toBe(2);
    expect(red?.color).toBe('#da291c');
    const cyan = sep.plates.find((p) => p.name === 'Cyan');
    expect(cyan?.objects).toBe(1);
    expect(cyan?.maxInk).toBeCloseTo(1);
    expect(sep.inkAliasIssues.map((i) => i.code)).toEqual(['duplicate-alias']);

    // Without aliases the original three spot plates are untouched.
    const plain = separations(doc);
    expect(plain.spotNames).toEqual(['Brand Red C', 'Brand Red U', 'Brand Blue']);
    expect(plain.inkAliasIssues).toEqual([]);
  });
});

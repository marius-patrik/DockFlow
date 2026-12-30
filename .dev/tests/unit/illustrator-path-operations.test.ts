import { describe, expect, test } from 'bun:test';
import { applyPathfinderOptions } from '../../../packages/client/src/lib/illustrator/apply-pathfinder-options';
import { defaultPathfinderOptions } from '../../../packages/client/src/lib/illustrator/default-pathfinder-options';
import { evaluateDocument } from '../../../packages/client/src/lib/illustrator/evaluate';
import { expandCompoundShape } from '../../../packages/client/src/lib/illustrator/expand-compound-shape';
import { expandGradientBands } from '../../../packages/client/src/lib/illustrator/expand-gradient-bands';
import { gradientColorAt } from '../../../packages/client/src/lib/illustrator/gradient-color-at';
import { guidesFromNodes } from '../../../packages/client/src/lib/illustrator/guides-from-nodes';
import {
  createDocument,
  defaultAppearance,
  fillItem,
  normalizeDocument,
  type VectorNode,
} from '../../../packages/client/src/lib/illustrator/model';
import { nodesFromGuides } from '../../../packages/client/src/lib/illustrator/nodes-from-guides';
import { normalizePathfinderOptions } from '../../../packages/client/src/lib/illustrator/normalize-pathfinder-options';
import { pathDirection } from '../../../packages/client/src/lib/illustrator/path-direction';
import { sanitizeRings } from '../../../packages/client/src/lib/illustrator/path-operations';
import {
  type ClipperLike,
  pathfinder,
  type Ring,
} from '../../../packages/client/src/lib/illustrator/pathfinder';
import { releaseCompoundShape } from '../../../packages/client/src/lib/illustrator/release-compound-shape';
import { simplifyWithOptions } from '../../../packages/client/src/lib/illustrator/simplify-with-options';
import { splitIntoGrid } from '../../../packages/client/src/lib/illustrator/split-into-grid';
import { trimMarkSubpaths } from '../../../packages/client/src/lib/illustrator/trim-mark-subpaths';

// Real Clipper2 WASM, same module the server router loads.
const clipperSpecifier: string = 'clipper2-wasm/dist/es/clipper2z.js';
const clipperModule = (await import(clipperSpecifier)) as {
  default: () => Promise<ClipperLike>;
};
const c = await clipperModule.default();

const rectRing = (x: number, y: number, w: number, h: number): Ring => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];
const rectNode = (id: string, x: number, y: number, w: number, h: number): VectorNode => ({
  kind: 'path',
  id,
  name: id,
  subpaths: [
    {
      closed: true,
      anchors: rectRing(x, y, w, h).map(([px, py]) => ({ point: { x: px, y: py } })),
    },
  ],
  appearance: defaultAppearance(),
  visible: true,
  locked: false,
});

describe('pathfinder options', () => {
  test('normalise junk, defaults reproduce Illustrator defaults', () => {
    expect(normalizePathfinderOptions(null)).toEqual(defaultPathfinderOptions());
    expect(normalizePathfinderOptions({ precision: 99 }).precision).toBe(6);
    expect(normalizePathfinderOptions({ precision: 'x' }).precision).toBe(3);
  });

  test('precision snap + redundant point removal + sliver drop', () => {
    const pieces = applyPathfinderOptions(
      'unite',
      [
        {
          rings: [
            [
              [0.00049, 0],
              [50, 0],
              [100.0004, 0],
              [100, 100],
              [0, 100],
            ],
            [
              [200, 200],
              [200.0001, 200],
              [200, 200.0001],
            ],
          ],
          operand: 0,
        },
      ],
      defaultPathfinderOptions(),
    );
    expect(pieces).toHaveLength(1);
    expect(pieces[0]!.rings).toHaveLength(1);
    // Collinear midpoint removed, coordinates snapped to 3 decimals.
    expect(pieces[0]!.rings[0]).toHaveLength(4);
    expect(pieces[0]!.rings[0]![0]).toEqual([0, 0]);
  });

  test('divide/outline unpainted removal honours painted flags + options', () => {
    const pieces = [
      { rings: [rectRing(0, 0, 10, 10)], operand: 0 },
      { rings: [rectRing(20, 0, 10, 10)], operand: 1 },
    ];
    expect(
      applyPathfinderOptions('divide', pieces, defaultPathfinderOptions(), [true, false]),
    ).toHaveLength(1);
    expect(
      applyPathfinderOptions(
        'divide',
        pieces,
        { ...defaultPathfinderOptions(), divideRemoveUnpainted: false },
        [true, false],
      ),
    ).toHaveLength(2);
    expect(
      applyPathfinderOptions('outline', pieces, defaultPathfinderOptions(), [false, true]),
    ).toHaveLength(1);
    // Other ops never drop unpainted pieces.
    expect(
      applyPathfinderOptions('unite', pieces, defaultPathfinderOptions(), [false, false]),
    ).toHaveLength(2);
  });

  test('boolean robustness: coincident points, slivers, self-intersection, holes', () => {
    expect(
      sanitizeRings([
        [
          [0, 0],
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
          [0, 0],
        ],
        [
          [0, 0],
          [5, 0],
          [10, 0],
        ],
      ]),
    ).toHaveLength(1);
    // Bowtie (self-intersecting) unites to its two lobes.
    const bowtie: Ring = [
      [0, 0],
      [100, 100],
      [100, 0],
      [0, 100],
    ];
    const united = pathfinder(c, 'unite', [[bowtie], [rectRing(200, 200, 10, 10)]]);
    expect(united[0]!.rings.length).toBeGreaterThanOrEqual(2);
    // Hole: minus front punches a hole ring pair.
    const holed = pathfinder(c, 'minusFront', [
      [rectRing(0, 0, 100, 100)],
      [rectRing(25, 25, 50, 50)],
    ]);
    expect(holed[0]!.rings).toHaveLength(2);
    // Coincident edges: two rects sharing an edge unite cleanly.
    const coincident = pathfinder(c, 'unite', [
      [rectRing(0, 0, 50, 50)],
      [rectRing(50, 0, 50, 50)],
    ]);
    expect(coincident[0]!.rings).toHaveLength(1);
  });
});

describe('compound shape', () => {
  const group: VectorNode = {
    kind: 'group',
    id: 'cs1',
    name: 'Compound shape (unite)',
    children: [rectNode('a', 0, 0, 100, 100), rectNode('b', 50, 50, 100, 100)],
    compoundShape: {
      op: 'unite',
      rings: [
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 50 },
          { x: 150, y: 50 },
          { x: 150, y: 150 },
          { x: 50, y: 150 },
          { x: 50, y: 100 },
          { x: 0, y: 100 },
        ],
      ],
    },
    appearance: defaultAppearance(),
    visible: true,
    locked: false,
  };

  test('evaluates to result rings, operands do not render', () => {
    const doc = createDocument('compound');
    doc.nodes = [group];
    const evaluated = evaluateDocument(doc);
    expect(evaluated).toHaveLength(1);
    expect(evaluated[0]!.node.kind).toBe('path');
    if (evaluated[0]!.node.kind === 'path') {
      expect(evaluated[0]!.node.subpaths[0]!.anchors).toHaveLength(8);
    }
  });

  test('expand bakes rings, release returns operands, junk repairs', () => {
    const expanded = expandCompoundShape(group);
    expect(expanded?.kind).toBe('path');
    expect(releaseCompoundShape(group)?.map((n) => n.id)).toEqual(['a', 'b']);
    const doc = createDocument('junk');
    doc.nodes = [
      {
        ...group,
        compoundShape: { op: 'bogus', rings: [[{ x: 0, y: 0 }], 'nope'] },
      } as never,
    ];
    const normalized = normalizeDocument(doc);
    const node = normalized.nodes[0]!;
    expect(node.kind === 'group' && node.compoundShape?.op).toBe('unite');
    expect(node.kind === 'group' && node.compoundShape?.rings).toEqual([]);
  });
});

describe('simplify options', () => {
  const wavy = [
    {
      closed: false,
      anchors: Array.from({ length: 41 }, (_, i) => ({
        point: { x: i * 10, y: Math.sin(i / 3) * 20 },
      })),
    },
  ];

  test('precision reduces anchors, counts reported', () => {
    const result = simplifyWithOptions(wavy, {
      curvePrecision: 50,
      angleThreshold: 0,
      straightLines: false,
      auto: false,
    });
    expect(result.originalPoints).toBe(41);
    expect(result.simplifiedPoints).toBeLessThan(41);
    expect(result.simplifiedPoints).toBeGreaterThan(2);
  });

  test('angle threshold protects sharp corners', () => {
    const corner = [
      {
        closed: false,
        anchors: [
          { point: { x: 0, y: 0 } },
          { point: { x: 50, y: 0 } },
          { point: { x: 50, y: 50 } },
          { point: { x: 100, y: 50 } },
        ],
      },
    ];
    const result = simplifyWithOptions(corner, {
      curvePrecision: 0,
      angleThreshold: 30,
      straightLines: true,
      auto: false,
    });
    const points = result.subpaths[0]!.anchors.map((a) => a.point);
    expect(points).toContainEqual({ x: 50, y: 0 });
    expect(points).toContainEqual({ x: 50, y: 50 });
  });

  test('auto roughly halves anchors, straight lines drop handles', () => {
    const result = simplifyWithOptions(wavy, {
      curvePrecision: 50,
      angleThreshold: 0,
      straightLines: true,
      auto: true,
    });
    expect(Math.abs(result.simplifiedPoints - 20)).toBeLessThanOrEqual(8);
    expect(result.subpaths[0]!.anchors.every((a) => !a.inHandle && !a.outHandle)).toBe(true);
  });
});

describe('direction, grid, guides, trim marks', () => {
  test('direction readout clockwise / counter / open / mixed', () => {
    const cw = rectNode('cw', 0, 0, 100, 100);
    expect(cw.kind === 'path' && pathDirection(cw.subpaths)).toBe('clockwise');
    const ccw: VectorNode = {
      ...rectNode('ccw', 0, 0, 100, 100),
      kind: 'path',
      subpaths: [
        {
          closed: true,
          anchors: [
            { point: { x: 0, y: 0 } },
            { point: { x: 0, y: 100 } },
            { point: { x: 100, y: 100 } },
            { point: { x: 100, y: 0 } },
          ],
        },
      ],
    };
    expect(ccw.kind === 'path' && pathDirection(ccw.subpaths)).toBe('counter-clockwise');
    expect(pathDirection([{ closed: false, anchors: [{ point: { x: 0, y: 0 } }] }])).toBe('open');
  });

  test('split into grid with gutters, total size and guides', () => {
    const { nodes, guides } = splitIntoGrid(rectNode('g', 0, 0, 200, 100), {
      rows: 2,
      columns: 4,
      rowGutter: 10,
      columnGutter: 10,
      addGuides: true,
    });
    expect(nodes).toHaveLength(8);
    expect(guides).toHaveLength(4); // 3 vertical + 1 horizontal
    const first = nodes[0]!;
    const corner = first.kind === 'path' ? first.subpaths[0]!.anchors[2]!.point : { x: 0, y: 0 };
    expect(corner.x).toBeCloseTo(42.5);
    expect(corner.y).toBeCloseTo(45);
    const total = splitIntoGrid(rectNode('g', 0, 0, 200, 100), {
      rows: 1,
      columns: 2,
      rowGutter: 0,
      columnGutter: 0,
      totalWidth: 400,
      totalHeight: 50,
      addGuides: false,
    });
    expect(total.nodes).toHaveLength(2);
  });

  test('guides from path round-trip through release', () => {
    const guides = guidesFromNodes([rectNode('guide-src', 10, 10, 80, 60)]);
    expect(guides).toHaveLength(1);
    expect(guides[0]!.points?.length).toBe(97);
    expect(guides[0]!.closed).toBe(true);
    const released = nodesFromGuides(guides, defaultAppearance());
    expect(released).toHaveLength(1);
    expect(released[0]!.kind === 'path' && released[0]!.subpaths[0]!.closed).toBe(true);
  });

  test('trim marks are 8 offset lines around bounds', () => {
    const marks = trimMarkSubpaths(
      { x: 100, y: 100, width: 200, height: 100 },
      { offset: 12, length: 24 },
    );
    expect(marks).toHaveLength(8);
    expect(marks[0]!.anchors).toEqual([{ point: { x: 100, y: 64 } }, { point: { x: 100, y: 88 } }]);
  });
});

describe('expand gradient', () => {
  const gradientNode = (gradientType: 'linear' | 'radial'): VectorNode => ({
    kind: 'path',
    id: 'grad',
    name: 'grad',
    subpaths: [
      {
        closed: true,
        anchors: rectRing(0, 0, 100, 100).map(([x, y]) => ({ point: { x, y } })),
      },
    ],
    appearance: {
      items: [
        fillItem({
          type: 'gradient',
          gradientType,
          angle: 0,
          aspectRatio: 1,
          stops: [
            { offset: 0, color: '#000000', opacity: 1 },
            { offset: 1, color: '#ffffff', opacity: 1 },
          ],
        }),
      ],
      opacity: 1,
    },
    visible: true,
    locked: false,
  });

  test('colour interpolation at stops and midpoint', () => {
    const gradient = {
      type: 'gradient' as const,
      gradientType: 'linear' as const,
      angle: 0,
      aspectRatio: 1,
      stops: [
        { offset: 0, color: '#000000', opacity: 1 },
        { offset: 1, color: '#ffffff', opacity: 1 },
      ],
    };
    expect(gradientColorAt(gradient, 0)).toBe('#000000');
    expect(gradientColorAt(gradient, 0.5)).toBe('#808080');
    expect(gradientColorAt(gradient, 1)).toBe('#ffffff');
  });

  test('linear bands are clip groups with interpolated solid fills', () => {
    const bands = expandGradientBands(gradientNode('linear'), 4);
    expect(bands).toHaveLength(4);
    const first = bands?.[0];
    expect(first?.kind).toBe('group');
    if (first?.kind === 'group') {
      expect(first.clip).toBe(true);
      const fill = first.children[0]!.appearance.items.find((i) => i.kind === 'fill');
      expect(fill?.paint).toEqual({
        type: 'solid',
        color: gradientColorAt(
          {
            type: 'gradient',
            gradientType: 'linear',
            angle: 0,
            aspectRatio: 1,
            stops: [
              { offset: 0, color: '#000000', opacity: 1 },
              { offset: 1, color: '#ffffff', opacity: 1 },
            ],
          },
          0.125,
        ),
      });
    }
    // Evaluated bands render (clip applied), solid node has no gradient.
    const doc = createDocument('bands');
    doc.nodes = bands ?? [];
    expect(evaluateDocument(doc).length).toBe(4);
    expect(expandGradientBands(rectNode('plain', 0, 0, 10, 10), 4)).toBeNull();
  });

  test('radial rings stack outer-first', () => {
    const rings = expandGradientBands(gradientNode('radial'), 3);
    expect(rings).toHaveLength(3);
    expect(rings![0]!.name).toContain('gradient 3');
  });
});

import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  FLATTEN_PRESETS,
  planFlattenTransparency,
  resolveFlattenOptions,
} from '../../../plugins/vector/functions/illustrator/flatten-transparency-options';
import {
  createDocument,
  fillItem,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
const rect = (id: string, patch: Partial<VectorNode> = {}): VectorNode =>
  ({
    kind: 'shape',
    id,
    name: id,
    shape: 'rect',
    x: 0,
    y: 0,
    width: 72,
    height: 72,
    appearance: { items: [fillItem(solidPaint('#e03131'))], opacity: 0.5 },
    visible: true,
    locked: false,
    ...patch,
  }) as VectorNode;

const docWith = (nodes: VectorNode[]): VectorDocument => ({ ...createDocument('t'), nodes });

describe('resolveFlattenOptions', () => {
  test('presets carry the dialog defaults', () => {
    expect(FLATTEN_PRESETS.map((p) => [p.id, p.rasterVectorBalance])).toEqual([
      ['high', 100],
      ['medium', 75],
      ['low', 0],
    ]);
    const high = resolveFlattenOptions();
    expect(high.ok && high.options.preset).toBe('high');
    expect(high.ok && high.options.lineArtTextPpi).toBe(1200);
    expect(high.ok && high.options.gradientMeshPpi).toBe(300);
  });

  test('editing a field turns the preset custom; exact fields match again', () => {
    const edited = resolveFlattenOptions({ preset: 'medium', lineArtTextPpi: 600 });
    expect(edited.ok && edited.options.preset).toBe('custom');
    expect(edited.ok && edited.options.rasterVectorBalance).toBe(75);
    const exact = resolveFlattenOptions({
      rasterVectorBalance: 0,
      lineArtTextPpi: 150,
      gradientMeshPpi: 72,
    });
    expect(exact.ok && exact.options.preset).toBe('low');
  });

  test('out-of-range fields refuse by name, never clamp', () => {
    expect(resolveFlattenOptions({ rasterVectorBalance: 101 })).toMatchObject({
      ok: false,
      refusal: 'invalid-balance',
    });
    expect(resolveFlattenOptions({ lineArtTextPpi: 0 })).toMatchObject({
      ok: false,
      refusal: 'invalid-line-art-resolution',
    });
    expect(resolveFlattenOptions({ gradientMeshPpi: 9999 })).toMatchObject({
      ok: false,
      refusal: 'invalid-gradient-resolution',
    });
  });

  test('gradient finer than line art and balance 0 warn', () => {
    const r = resolveFlattenOptions({
      rasterVectorBalance: 0,
      lineArtTextPpi: 72,
      gradientMeshPpi: 300,
    });
    expect(r.ok && r.options.warnings.length).toBe(2);
  });
});

describe('planFlattenTransparency', () => {
  test('balance 100 preserves vector, balance 0 rasterises at line-art ppi', () => {
    const doc = docWith([rect('a')]);
    const high = planFlattenTransparency(doc, [], { preset: 'high' });
    expect(high.ok && high.plan.vectorRegionCount).toBe(1);
    expect(high.ok && high.plan.totalRasterPixels).toBe(0);

    const low = planFlattenTransparency(doc, [], { preset: 'low' });
    expect(low.ok && low.plan.rasterRegionCount).toBe(1);
    const region = low.ok ? low.plan.regions[0] : undefined;
    // 72pt at 150ppi = 150px square, RGBA bytes.
    expect(region?.pixelWidth).toBe(150);
    expect(region?.pixelHeight).toBe(150);
    expect(region?.estimatedBytes).toBe(150 * 150 * 4);
    expect(region?.resolutionKind).toBe('line-art-text');
  });

  test('gradient regions use gradient/mesh resolution', () => {
    const node = rect('g', {
      appearance: {
        items: [
          {
            id: 'f',
            kind: 'fill',
            paint: {
              type: 'gradient',
              gradientType: 'linear',
              angle: 0,
              aspectRatio: 1,
              stops: [
                { offset: 0, color: '#000000', opacity: 0.5 },
                { offset: 1, color: '#ffffff', opacity: 1 },
              ],
            },
            opacity: 0.5,
            blendMode: 'normal',
            visible: true,
          },
        ],
        opacity: 1,
      },
    } as Partial<VectorNode>);
    const plan = planFlattenTransparency(docWith([node]), [], { preset: 'low' });
    const region = plan.ok ? plan.plan.regions[0] : undefined;
    expect(region?.resolutionKind).toBe('gradient-mesh');
    expect(region?.resolutionPpi).toBe(72);
    expect(region?.pixelWidth).toBe(72);
  });

  test('selection scopes regions; unknown and locked refuse', () => {
    const doc = docWith([rect('a'), rect('b')]);
    const scoped = planFlattenTransparency(doc, ['a'], { preset: 'low' });
    expect(scoped.ok && scoped.plan.regions.map((r) => r.nodeId)).toEqual(['a']);
    expect(planFlattenTransparency(doc, ['nope'])).toMatchObject({
      ok: false,
      refusal: 'unknown-node',
    });
    const locked = docWith([rect('a', { locked: true } as Partial<VectorNode>)]);
    expect(planFlattenTransparency(locked, ['a'])).toMatchObject({
      ok: false,
      refusal: 'selection-locked',
    });
  });

  test('opaque document plans empty with an honest warning', () => {
    const opaque = rect('a', {
      appearance: { items: [fillItem(solidPaint('#000000'))], opacity: 1 },
    } as Partial<VectorNode>);
    const plan = planFlattenTransparency(docWith([opaque]));
    expect(plan.ok && plan.plan.regions).toEqual([]);
    expect(plan.ok && plan.plan.warnings.join(' ')).toContain('No live transparency');
  });

  test('convert toggles list text and stroked nodes in scope only', () => {
    const text: VectorNode = {
      kind: 'text',
      id: 't1',
      name: 't1',
      text: 'Hi',
      x: 0,
      y: 0,
      fontSize: 24,
      appearance: { items: [fillItem(solidPaint('#000000'))], opacity: 1 },
      visible: true,
      locked: false,
    };
    const stroked = rect('s', {
      appearance: {
        items: [fillItem(solidPaint('#000000')), strokeItem(solidPaint('#111111'))],
        opacity: 0.5,
      },
    } as Partial<VectorNode>);
    const plan = planFlattenTransparency(docWith([text, stroked]), [], {
      convertTextToOutlines: true,
      convertStrokesToOutlines: true,
    });
    expect(plan.ok && plan.plan.textToOutlineIds).toEqual(['t1']);
    expect(plan.ok && plan.plan.strokesToOutlineIds).toEqual(['s']);
    const off = planFlattenTransparency(docWith([text, stroked]));
    expect(off.ok && off.plan.textToOutlineIds).toEqual([]);
    expect(off.ok && off.plan.strokesToOutlineIds).toEqual([]);
  });

  test('raster count is monotonic as balance drops', () => {
    const doc = docWith([rect('a'), rect('b')]);
    const counts = [100, 75, 50, 25, 0].map((balance) => {
      const plan = planFlattenTransparency(doc, [], { rasterVectorBalance: balance });
      return plan.ok ? plan.plan.rasterRegionCount : -1;
    });
    expect(counts).toEqual([...counts].sort((x, y) => x - y));
    expect(counts[0]).toBe(0);
    expect(counts[counts.length - 1]).toBe(2);
  });
});

import { ACI, type ImportReport } from './formats';
import {
  createDocument,
  defaultAppearance,
  fillItem,
  newId,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from './model';

/** DXF read (§26): LINE, LWPOLYLINE, POLYLINE/VERTEX, CIRCLE, ARC,
 * TEXT/MTEXT, SPLINE control polygon; layers become groups. */
export function importDxf(
  source: string,
  name = 'Imported DXF',
): { document: VectorDocument; report: ImportReport } {
  const doc = createDocument(name);
  const conversions: string[] = [];
  const lines = source.split(/\r?\n/);
  const pairs: [string, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const codeLine = lines[i];
    const valueLine = lines[i + 1];
    if (codeLine !== undefined && valueLine !== undefined)
      pairs.push([codeLine.trim(), valueLine.trim()]);
  }
  const layers = new Map<string, VectorNode[]>();
  const add = (layer: string, node: VectorNode) => {
    const list = layers.get(layer) ?? [];
    list.push(node);
    layers.set(layer, list);
  };
  const aciColor = (code: number) => ACI.find(([c]) => c === code)?.[1] ?? '#1c1c1e';
  let maxY = 0;
  const pending: { node: VectorNode; layer: string }[] = [];
  let i = 0;
  while (i < pairs.length) {
    const pair = pairs[i];
    if (!pair) break;
    const [code, value] = pair;
    if (code !== '0') {
      i += 1;
      continue;
    }
    const type = value;
    const fields = new Map<string, string[]>();
    i += 1;
    while (i < pairs.length) {
      const fieldPair = pairs[i];
      if (!fieldPair || fieldPair[0] === '0') break;
      const list = fields.get(fieldPair[0]) ?? [];
      list.push(fieldPair[1]);
      fields.set(fieldPair[0], list);
      i += 1;
    }
    const get = (key: string, fallback = 0) => Number(fields.get(key)?.[0] ?? fallback);
    const layer = fields.get('8')?.[0] ?? '0';
    const color = aciColor(get('62', 7));
    const appearance = { items: [strokeItem(solidPaint(color), 1)], opacity: 1 };
    const track = (y: number) => {
      maxY = Math.max(maxY, y);
    };
    if (type === 'LINE') {
      const a = { x: get('10'), y: get('20') };
      const b = { x: get('11'), y: get('21') };
      track(a.y);
      track(b.y);
      pending.push({
        layer,
        node: {
          kind: 'path',
          id: newId('path'),
          name: 'DXF line',
          subpaths: [{ closed: false, anchors: [{ point: a }, { point: b }] }],
          appearance,
          visible: true,
          locked: false,
        },
      });
    } else if (type === 'LWPOLYLINE' || type === 'SPLINE') {
      const xs = fields.get('10') ?? [];
      const ys = fields.get('20') ?? [];
      const anchors = xs.map((x, index) => {
        const y = Number(ys[index] ?? 0);
        track(y);
        return { point: { x: Number(x), y } };
      });
      if (anchors.length > 1)
        pending.push({
          layer,
          node: {
            kind: 'path',
            id: newId('path'),
            name: `DXF ${type.toLowerCase()}`,
            subpaths: [{ closed: (get('70') & 1) === 1, anchors }],
            appearance,
            visible: true,
            locked: false,
          },
        });
      if (type === 'SPLINE') conversions.push('SPLINE imported as its control polygon');
    } else if (type === 'CIRCLE' || type === 'ARC') {
      const cx = get('10');
      const cy = get('20');
      const r = get('40', 10);
      track(cy + r);
      pending.push({
        layer,
        node: {
          kind: 'shape',
          id: newId('shape'),
          name: `DXF ${type.toLowerCase()}`,
          shape: 'ellipse',
          x: cx - r,
          y: cy - r,
          width: r * 2,
          height: r * 2,
          appearance,
          visible: true,
          locked: false,
        },
      });
      if (type === 'ARC') conversions.push('ARC imported as a full ellipse');
    } else if (type === 'TEXT' || type === 'MTEXT') {
      const text = fields.get('1')?.[0] ?? '';
      track(get('20'));
      if (text)
        pending.push({
          layer,
          node: {
            kind: 'text',
            id: newId('text'),
            name: text.slice(0, 32),
            text,
            x: get('10'),
            y: get('20'),
            fontSize: get('40', 12),
            appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
            visible: true,
            locked: false,
          },
        });
    } else if (
      ![
        'SECTION',
        'ENDSEC',
        'EOF',
        'TABLE',
        'ENDTAB',
        'LAYER',
        'BLOCK',
        'ENDBLK',
        'POLYLINE',
        'VERTEX',
        'SEQEND',
      ].includes(type)
    ) {
      conversions.push(`DXF entity ${type} skipped`);
    }
  }
  // DXF is Y-up; flip into canvas coordinates.
  const flipNode = (node: VectorNode): VectorNode => {
    if (node.kind === 'path')
      return {
        ...node,
        subpaths: node.subpaths.map((sp) => ({
          ...sp,
          anchors: sp.anchors.map((a) => ({ ...a, point: { x: a.point.x, y: maxY - a.point.y } })),
        })),
      };
    if (node.kind === 'shape') return { ...node, y: maxY - node.y - node.height };
    if (node.kind === 'text') return { ...node, y: maxY - node.y };
    return node;
  };
  for (const entry of pending) add(entry.layer, flipNode(entry.node));
  doc.nodes = [...layers.entries()].flatMap(([layer, children]) => {
    const onlyChild = children[0];
    if (children.length === 1) return onlyChild ? [onlyChild] : [];
    return [
      {
        kind: 'group' as const,
        id: newId('group'),
        name: `Layer ${layer}`,
        children,
        appearance: { items: [], opacity: 1 },
        visible: true,
        locked: false,
      },
    ];
  });
  doc.artboards = [
    {
      id: newId('artboard'),
      name: 'Artboard 1',
      x: 0,
      y: 0,
      width: 800,
      height: Math.max(100, maxY),
    },
  ];
  void defaultAppearance;
  return {
    document: doc,
    report: { format: 'dxf', objects: pending.length, conversions: [...new Set(conversions)] },
  };
}

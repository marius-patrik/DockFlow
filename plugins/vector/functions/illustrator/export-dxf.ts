import { evaluateDocument } from './evaluate';
import { ACI } from './formats';
import { num } from './formats-num';
import { rgb01 } from './formats-rgb01';
import { flattenSubpath, nodeSubpaths, solidPaint, type VectorDocument } from './model';
import { paintBaseColor } from './paint-base-color';

function nearestAci(color: string): number {
  const [r, g, b] = rgb01(color);
  let best = 7;
  let bestDistance = Infinity;
  for (const [code, hex] of ACI) {
    const [cr, cg, cb] = rgb01(hex);
    const distance = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = code;
    }
  }
  return best;
}

/** DXF write (§26): R2000 ASCII, one layer per top-level object,
 * LWPOLYLINE geometry (curves flattened at export fidelity, stated in
 * the header comment), TEXT entities, ACI colours. */
export function exportDxf(doc: VectorDocument): string {
  const out: string[] = [
    '999',
    'Dockflow Vector DXF — curves flattened to polylines, ACI colours',
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$ACADVER',
    '1',
    'AC1015',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];
  const board = doc.artboards[0] ?? { x: 0, y: 0, height: 600 };
  const flipY = (y: number) => board.y + board.height - y;
  let layerIndex = 0;
  for (const entry of evaluateDocument(doc, { forPrint: true })) {
    const node = entry.node;
    if (!node.visible) continue;
    layerIndex += 1;
    const layer = `${layerIndex}-${node.name.replace(/[^A-Za-z0-9_-]/g, '_')}`.slice(0, 64);
    if (node.kind === 'text') {
      out.push(
        '0',
        'TEXT',
        '8',
        layer,
        '10',
        num(node.x),
        '20',
        num(flipY(node.y)),
        '30',
        '0',
        '40',
        num(node.fontSize),
        '1',
        node.text,
      );
      continue;
    }
    const stroke = node.appearance.items.find((i) => i.kind === 'stroke' && i.visible);
    const fill = node.appearance.items.find((i) => i.kind === 'fill' && i.visible);
    const color =
      paintBaseColor((stroke ?? fill)?.paint ?? solidPaint('#000000'), doc.swatches) ?? '#000000';
    for (const sp of nodeSubpaths(node)) {
      const pts = flattenSubpath(sp, 16);
      out.push(
        '0',
        'LWPOLYLINE',
        '8',
        layer,
        '62',
        String(nearestAci(color)),
        '90',
        String(pts.length),
        '70',
        sp.closed ? '1' : '0',
      );
      for (const pt of pts) out.push('10', num(pt.x), '20', num(flipY(pt.y)));
    }
  }
  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\n');
}

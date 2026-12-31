import { formatMeasure } from './format-measure';
import {
  type DimensionSpec,
  defaultAppearance,
  fillItem,
  newId,
  solidPaint,
  strokeItem,
  type Vec,
  type VectorNode,
} from './model';
import { ILLUSTRATOR_TEXT_FONT_SIZE } from './text';

const lineNode = (name: string, pts: Vec[], color = '#1971c2', weight = 0.75): VectorNode => ({
  kind: 'path',
  id: newId('dim'),
  name,
  subpaths: [{ closed: false, anchors: pts.map((point) => ({ point })) }],
  appearance: { items: [strokeItem(solidPaint(color), weight)], opacity: 1 },
  visible: true,
  locked: false,
});

const arrowNode = (tip: Vec, angleRad: number, size = 7): VectorNode => {
  const left = {
    x: tip.x - size * Math.cos(angleRad - 0.42),
    y: tip.y - size * Math.sin(angleRad - 0.42),
  };
  const right = {
    x: tip.x - size * Math.cos(angleRad + 0.42),
    y: tip.y - size * Math.sin(angleRad + 0.42),
  };
  return {
    kind: 'path',
    id: newId('dim-arrow'),
    name: 'Dimension arrow',
    subpaths: [{ closed: true, anchors: [{ point: tip }, { point: left }, { point: right }] }],
    appearance: { items: [fillItem(solidPaint('#1971c2'))], opacity: 1 },
    visible: true,
    locked: false,
  };
};

const textNode = (text: string, at: Vec): VectorNode => ({
  kind: 'text',
  id: newId('dim-text'),
  name: `Dimension ${text}`,
  text,
  x: at.x,
  y: at.y,
  fontSize: ILLUSTRATOR_TEXT_FONT_SIZE.dimensionLabel,
  appearance: { items: [fillItem(solidPaint('#1971c2'))], opacity: 1 },
  visible: true,
  locked: false,
});

/** Regenerate the artwork group for a dimension spec (live object). */
export function dimensionArtwork(spec: DimensionSpec): VectorNode {
  const children: VectorNode[] = [];
  const { p1, p2 } = spec;
  if (spec.kind === 'linear') {
    const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const normal = { x: -Math.sin(angle), y: Math.cos(angle) };
    const off = (p: Vec): Vec => ({
      x: p.x + normal.x * spec.offset,
      y: p.y + normal.y * spec.offset,
    });
    const a = off(p1);
    const b = off(p2);
    children.push(lineNode('Extension', [p1, { x: a.x + normal.x * 6, y: a.y + normal.y * 6 }]));
    children.push(lineNode('Extension', [p2, { x: b.x + normal.x * 6, y: b.y + normal.y * 6 }]));
    children.push(lineNode('Dimension line', [a, b]));
    children.push(arrowNode(a, angle + Math.PI));
    children.push(arrowNode(b, angle));
    const label =
      spec.textOverride ??
      formatMeasure(Math.hypot(p2.x - p1.x, p2.y - p1.y), spec.units, spec.precision);
    children.push(textNode(label, { x: (a.x + b.x) / 2 - 14, y: (a.y + b.y) / 2 - 4 }));
  } else if (spec.kind === 'angular') {
    const center = spec.center ?? p1;
    const r = Math.max(10, spec.offset);
    const a1 = Math.atan2(p1.y - center.y, p1.x - center.x);
    const a2 = Math.atan2(p2.y - center.y, p2.x - center.x);
    let sweep = a2 - a1;
    while (sweep > Math.PI) sweep -= Math.PI * 2;
    while (sweep < -Math.PI) sweep += Math.PI * 2;
    const arc: Vec[] = [];
    const steps = Math.max(8, Math.round(Math.abs(sweep) / 0.08));
    for (let i = 0; i <= steps; i++) {
      const a = a1 + (sweep * i) / steps;
      arc.push({ x: center.x + r * Math.cos(a), y: center.y + r * Math.sin(a) });
    }
    children.push(lineNode('Angle arm', [center, p1]));
    children.push(lineNode('Angle arm', [center, p2]));
    children.push(lineNode('Angle arc', arc));
    children.push(
      arrowNode(arc[arc.length - 1] ?? center, a2 + (sweep >= 0 ? Math.PI / 2 : -Math.PI / 2)),
    );
    const mid = a1 + sweep / 2;
    const label =
      spec.textOverride ?? `${((Math.abs(sweep) * 180) / Math.PI).toFixed(spec.precision)}°`;
    children.push(
      textNode(label, {
        x: center.x + (r + 12) * Math.cos(mid) - 10,
        y: center.y + (r + 12) * Math.sin(mid),
      }),
    );
  } else {
    const center = spec.center ?? p1;
    const radius = Math.hypot(p2.x - center.x, p2.y - center.y);
    const angle = Math.atan2(p2.y - center.y, p2.x - center.x);
    children.push(lineNode('Radius line', [center, p2]));
    children.push(arrowNode(p2, angle));
    const label = spec.textOverride ?? `R ${formatMeasure(radius, spec.units, spec.precision)}`;
    children.push(
      textNode(label, {
        x: (center.x + p2.x) / 2 - 12,
        y: (center.y + p2.y) / 2 - 5,
      }),
    );
  }
  const appearance = defaultAppearance();
  appearance.items = [];
  return {
    kind: 'group',
    id: spec.nodeId,
    name: `Dimension (${spec.kind})`,
    children,
    appearance,
    visible: true,
    locked: false,
  };
}

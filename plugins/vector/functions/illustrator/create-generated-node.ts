import { createShapeNode } from './create-shape-node';
import type { Anchor, Appearance, Subpath, VectorNode } from './model';
import type { ShapeSpec } from './shapes';
import { clamp } from './shapes-clamp';
import { rad } from './shapes-rad';

function pathNode(
  name: string,
  subpaths: Subpath[],
  appearance: Appearance,
  makeId: () => string,
): VectorNode {
  return { kind: 'path', id: makeId(), name, subpaths, appearance, visible: true, locked: false };
}

/** Arc, spiral, grids and flare generate grouped/path artwork. */
export function createGeneratedNode(
  spec: ShapeSpec,
  appearance: Appearance,
  makeId: () => string,
): VectorNode {
  const x = spec.x ?? 0;
  const y = spec.y ?? 0;
  const w = clamp(spec.width ?? 100, 1, 100000);
  const h = clamp(spec.height ?? 100, 1, 100000);
  if (spec.kind === 'arc') {
    const sweep = clamp(spec.angle ?? 90, -360, 360);
    const start = spec.rotation ?? -90;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const steps = Math.max(2, Math.ceil(Math.abs(sweep) / 15));
    const anchors: Anchor[] = Array.from({ length: steps + 1 }, (_, i) => {
      const a = rad(start + (sweep * i) / steps);
      return { point: { x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) } };
    });
    if (spec.filled) anchors.push({ point: { x: cx, y: cy } });
    return pathNode('arc', [{ closed: spec.filled === true, anchors }], appearance, makeId);
  }
  if (spec.kind === 'spiral') {
    const segments = clamp(Math.round(spec.segments ?? 10), 1, 200);
    const decay = clamp(spec.decay ?? 80, 1, 99) / 100;
    const direction = spec.style === 'counterclockwise' ? -1 : 1;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const steps = segments * 16;
    const anchors: Anchor[] = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const angle = direction * t * segments * (Math.PI / 2);
      const scale = decay ** (t * segments);
      return {
        point: {
          x: cx + (w / 2) * scale * Math.cos(angle),
          y: cy + (h / 2) * scale * Math.sin(angle),
        },
      };
    });
    return pathNode('spiral', [{ closed: false, anchors }], appearance, makeId);
  }
  if (spec.kind === 'flare') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const children: VectorNode[] = [
      createShapeNode({ kind: 'ellipse', x, y, width: w, height: h }, appearance, makeId),
    ];
    const halo = clamp(spec.haloRadius ?? w * 0.75, 1, 100000);
    children.push(
      createShapeNode(
        { kind: 'ellipse', x: cx - halo, y: cy - halo, width: halo * 2, height: halo * 2 },
        appearance,
        makeId,
      ),
    );
    const rings = clamp(Math.round(spec.rings ?? 4), 0, 50);
    for (let i = 1; i <= rings; i++) {
      const r = (halo * i) / (rings + 1) + w / 2;
      const offset = i * w * 0.35;
      children.push(
        createShapeNode(
          {
            kind: 'ellipse',
            x: cx + offset - r / 3,
            y: cy + offset * 0.6 - r / 3,
            width: (r * 2) / 3,
            height: (r * 2) / 3,
          },
          appearance,
          makeId,
        ),
      );
    }
    const rays = clamp(Math.round(spec.rays ?? 12), 0, 200);
    const rayAnchors: Subpath[] = Array.from({ length: rays }, (_, i) => {
      const a = (i / Math.max(1, rays)) * Math.PI * 2;
      return {
        closed: false,
        anchors: [
          { point: { x: cx, y: cy } },
          { point: { x: cx + halo * Math.cos(a), y: cy + halo * Math.sin(a) } },
        ],
      };
    });
    if (rays) children.push(pathNode('flare rays', rayAnchors, appearance, makeId));
    return {
      kind: 'group',
      id: makeId(),
      name: 'flare',
      children,
      appearance,
      visible: true,
      locked: false,
    };
  }
  // Grids: grouped lines, optional fill frame, skew shifts divider spacing.
  const children: VectorNode[] = [];
  if (spec.kind === 'polar-grid') {
    const concentric = clamp(Math.round(spec.concentricDividers ?? 4), 0, 200);
    const radial = clamp(Math.round(spec.radialDividers ?? 8), 0, 360);
    const skew = clamp(spec.skew ?? 0, -100, 100) / 100;
    for (let i = 0; i <= concentric; i++) {
      const t = concentric === 0 ? 1 : (i / concentric) ** (1 + skew * 0.5);
      children.push(
        createShapeNode(
          {
            kind: 'ellipse',
            x: x + (w * (1 - t)) / 2,
            y: y + (h * (1 - t)) / 2,
            width: w * t,
            height: h * t,
          },
          appearance,
          makeId,
        ),
      );
    }
    const cx = x + w / 2;
    const cy = y + h / 2;
    const lines: Subpath[] = Array.from({ length: radial }, (_, i) => {
      const a = (i / Math.max(1, radial)) * Math.PI * 2;
      return {
        closed: false,
        anchors: [
          { point: { x: cx, y: cy } },
          { point: { x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) } },
        ],
      };
    });
    if (radial) children.push(pathNode('polar dividers', lines, appearance, makeId));
  } else {
    const rows = clamp(Math.round(spec.rows ?? 4), 0, 500);
    const columns = clamp(Math.round(spec.columns ?? 4), 0, 500);
    const skew = clamp(spec.skew ?? 0, -100, 100) / 100;
    if (spec.filled || spec.useOutsideAsFrame) {
      children.push(
        createShapeNode({ kind: 'rectangle', x, y, width: w, height: h }, appearance, makeId),
      );
    }
    const lines: Subpath[] = [];
    for (let i = spec.useOutsideAsFrame ? 1 : 0; i <= columns; i++) {
      const t = columns === 0 ? 0 : (i / columns) ** (1 + skew * 0.5);
      lines.push({
        closed: false,
        anchors: [{ point: { x: x + w * t, y } }, { point: { x: x + w * t, y: y + h } }],
      });
    }
    for (let i = spec.useOutsideAsFrame ? 1 : 0; i <= rows; i++) {
      const t = rows === 0 ? 0 : (i / rows) ** (1 - skew * 0.5);
      lines.push({
        closed: false,
        anchors: [{ point: { x, y: y + h * t } }, { point: { x: x + w, y: y + h * t } }],
      });
    }
    children.push(pathNode('grid lines', lines, appearance, makeId));
  }
  return {
    kind: 'group',
    id: makeId(),
    name: spec.kind,
    children,
    appearance,
    visible: true,
    locked: false,
  };
}

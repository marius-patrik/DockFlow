import type { CadSketchFeature, CadSketchHost } from '../cad-types';
import { ORIGIN_FRAMES, type SketchFrame, type Vec3 } from './sketch-planes';
import { finite } from './sketch-planes-finite';

const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const norm3 = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * Resolve a sketch's frame. `constructionFrames` maps construction
 * plane feature id → frame (from recompute reference geometry);
 * an unknown host or missing construction frame falls back to the
 * origin plane so junk input never crashes a solve.
 */
export function resolveSketchFrame(
  sketch: Pick<CadSketchFeature, 'plane'> & {
    planeId?: string | undefined;
    host?: CadSketchFeature['host'] | undefined;
    orientation?: { flipNormal?: boolean | undefined; swapAxes?: boolean | undefined } | undefined;
  },
  constructionFrames: Record<string, SketchFrame> = {},
): SketchFrame {
  const host: CadSketchHost =
    sketch.planeId !== undefined
      ? { kind: 'construction', planeId: sketch.planeId }
      : (sketch.host ?? { kind: 'origin', plane: sketch.plane ?? 'XY' });
  let frame: SketchFrame;
  switch (host.kind) {
    case 'construction': {
      const found = constructionFrames[host.planeId];
      frame = found
        ? { ...found, hostKind: 'construction' }
        : { origin: [0, 0, 0], ...ORIGIN_FRAMES.XY, hostKind: 'construction' };
      break;
    }
    case 'planar-face': {
      const offset = finite(host.offset, 0);
      frame =
        host.face === 'bottom'
          ? {
              origin: [0, 0, offset],
              xAxis: [1, 0, 0],
              yAxis: [0, -1, 0],
              normal: [0, 0, -1],
              hostKind: host.kind,
            }
          : { origin: [0, 0, offset], ...ORIGIN_FRAMES.XY, hostKind: host.kind };
      break;
    }
    case 'tangent-cylinder': {
      const radius = Math.max(0.001, finite(host.radius, 10));
      const a = (finite(host.angleDeg, 0) * Math.PI) / 180;
      const cx = finite(host.centre?.[0], 0);
      const cy = finite(host.centre?.[1], 0);
      const normal: Vec3 = [Math.cos(a), Math.sin(a), 0];
      frame = {
        origin: [cx + radius * normal[0], cy + radius * normal[1], 0],
        xAxis: [-Math.sin(a), Math.cos(a), 0],
        yAxis: [0, 0, 1],
        normal,
        hostKind: host.kind,
      };
      break;
    }
    default: {
      const plane = host.plane === 'XZ' || host.plane === 'YZ' ? host.plane : 'XY';
      frame = { origin: [0, 0, 0], ...ORIGIN_FRAMES[plane], hostKind: 'origin' };
    }
  }
  const orientation = sketch.orientation ?? {};
  let { xAxis, yAxis, normal } = frame;
  if (orientation.swapAxes) {
    [xAxis, yAxis] = [yAxis, xAxis];
    normal = norm3(cross3(xAxis, yAxis));
  }
  if (orientation.flipNormal) {
    const neg = (v: Vec3): Vec3 => v.map((c) => (c === 0 ? 0 : -c)) as Vec3;
    yAxis = neg(yAxis);
    normal = neg(normal);
  }
  return { ...frame, xAxis, yAxis, normal };
}

import type {
  BlenderGreasePencil,
  BlenderGreasePencilPoint,
  BlenderGreasePencilStroke,
  Vec3,
} from '../scene-types';
import { keyframeAt } from './keyframe-at';
import { greasePencilTextureFactor } from './texture-sample';

/** Display/export mesh for a Grease Pencil data-block at a frame:
 * visible layers' held keyframe strokes as camera-agnostic ribbons
 * (width = point radius, colour = material stroke colour blended by
 * point/layer opacity), fill strokes as centroid fans, onion-skin
 * ghosts included on request. Restored after union merges dropped it
 * while BlenderViewport/export-gltf kept importing it. */
export function greasePencilMesh(
  data: BlenderGreasePencil,
  frame: number,
  includeGhosts = false,
): import('.././scene-types').BlenderMesh {
  const materials = new Map(data.materials.map((m) => [m.id, m]));
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const colors: Vec3[] = [];
  const push = (co: Vec3, color: [number, number, number], opacity: number) => {
    vertices.push(co);
    colors.push([
      1 + (color[0] - 1) * opacity,
      1 + (color[1] - 1) * opacity,
      1 + (color[2] - 1) * opacity,
    ]);
    return vertices.length - 1;
  };
  const groups: {
    strokes: BlenderGreasePencilStroke[];
    opacity: number;
    tint?: [number, number, number];
  }[] = [];
  for (const layer of data.layers) {
    if (layer.hide || !layer.useInViewLayer) continue;
    const held = keyframeAt(layer, frame);
    if (held && !held.blank) groups.push({ strokes: held.strokes, opacity: layer.opacity });
    if (includeGhosts && data.onionSkinning.enabled && layer.onionSkinning) {
      for (const key of layer.keyframes
        .filter((k) => k.frame < frame)
        .slice(-data.onionSkinning.before))
        groups.push({
          strokes: key.strokes,
          opacity: data.onionSkinning.opacity,
          tint: data.onionSkinning.beforeColor,
        });
      for (const key of layer.keyframes
        .filter((k) => k.frame > frame)
        .slice(0, data.onionSkinning.after))
        groups.push({
          strokes: key.strokes,
          opacity: data.onionSkinning.opacity,
          tint: data.onionSkinning.afterColor,
        });
    }
  }
  for (const group of groups) {
    for (const stroke of group.strokes) {
      const material = materials.get(stroke.materialId);
      const base =
        group.tint ??
        (stroke.fill && material?.showFill
          ? ([material.fillColor[0], material.fillColor[1], material.fillColor[2]] as [
              number,
              number,
              number,
            ])
          : material
            ? ([material.strokeColor[0], material.strokeColor[1], material.strokeColor[2]] as [
                number,
                number,
                number,
              ])
            : ([0, 0, 0] as [number, number, number]));
      if (stroke.fill && stroke.points.length >= 3) {
        const centroid = stroke.points
          .reduce<Vec3>(
            (acc, p) => [acc[0] + p.position[0], acc[1] + p.position[1], acc[2] + p.position[2]],
            [0, 0, 0],
          )
          .map((v) => v / stroke.points.length) as Vec3;
        const centre = push(centroid, base, group.opacity);
        const ring = stroke.points.map((p) =>
          push(
            p.position,
            base,
            group.opacity * p.opacity * greasePencilTextureFactor(stroke.texture, p.uv),
          ),
        );
        ring.forEach((vertex, i) => {
          faces.push([centre, vertex, ring[(i + 1) % ring.length] as number]);
        });
        continue;
      }
      const pairs: [number, number][] = [];
      stroke.points.forEach((point, i) => {
        const next = stroke.points[
          Math.min(i + 1, stroke.points.length - 1)
        ] as BlenderGreasePencilPoint;
        const prev = stroke.points[Math.max(i - 1, 0)] as BlenderGreasePencilPoint;
        const dir: Vec3 = [
          next.position[0] - prev.position[0],
          next.position[1] - prev.position[1],
          next.position[2] - prev.position[2],
        ];
        const len = Math.hypot(...dir) || 1;
        // Perpendicular in the stroke plane; Z fallback for vertical runs.
        let perp: Vec3 = [-dir[1] / len, dir[0] / len, 0];
        if (Math.hypot(...perp) < 0.01) perp = [1, 0, 0];
        const w = Math.max(point.radius, 0.001);
        const opacity =
          group.opacity * point.opacity * greasePencilTextureFactor(stroke.texture, point.uv);
        pairs.push([
          push(
            [
              point.position[0] + perp[0] * w,
              point.position[1] + perp[1] * w,
              point.position[2] + perp[2] * w,
            ],
            base,
            opacity,
          ),
          push(
            [
              point.position[0] - perp[0] * w,
              point.position[1] - perp[1] * w,
              point.position[2] - perp[2] * w,
            ],
            base,
            opacity,
          ),
        ]);
      });
      for (let i = 0; i + 1 < pairs.length; i++) {
        const a = pairs[i] as [number, number];
        const b = pairs[i + 1] as [number, number];
        faces.push([a[0], a[1], b[1], b[0]]);
      }
      if (stroke.cyclic && pairs.length > 2) {
        const a = pairs[pairs.length - 1] as [number, number];
        const b = pairs[0] as [number, number];
        faces.push([a[0], a[1], b[1], b[0]]);
      }
    }
  }
  return {
    vertices,
    faces,
    sculpt: { mask: vertices.map(() => 0), faceSets: faces.map(() => 0), colors },
  };
}

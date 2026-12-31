import type { CornerType, LiveShape } from './model';
import { normalizeLiveShape } from './normalize-live-shape';
import type { ShapeNode } from './shapes';

/** Scale/rotate/reflect keep the shape live; radii scale with size. */
export function transformLiveShape(
  node: ShapeNode,
  transform: {
    scaleX?: number | undefined;
    scaleY?: number | undefined;
    rotate?: number | undefined;
    reflectX?: boolean | undefined;
    reflectY?: boolean | undefined;
  },
): ShapeNode {
  const scaleX = transform.scaleX ?? 1;
  const scaleY = transform.scaleY ?? 1;
  const radiusScale = Math.sqrt(Math.abs(scaleX * scaleY)) || 1;
  const radii = node.live?.cornerRadii?.map((r) => r * radiusScale) as LiveShape['cornerRadii'];
  const sourceTypes = node.live?.cornerTypes;
  const types: [CornerType, CornerType, CornerType, CornerType] | undefined = sourceTypes
    ? [sourceTypes[0], sourceTypes[1], sourceTypes[2], sourceTypes[3]]
    : undefined;
  if (types && transform.reflectX)
    [types[0], types[1], types[3], types[2]] = [types[1], types[0], types[2], types[3]];
  if (types && transform.reflectY)
    [types[0], types[3], types[1], types[2]] = [types[3], types[0], types[2], types[1]];
  const reflectedRadii: [number, number, number, number] | undefined = radii
    ? [radii[0] ?? 0, radii[1] ?? 0, radii[2] ?? 0, radii[3] ?? 0]
    : undefined;
  if (reflectedRadii && transform.reflectX)
    [reflectedRadii[0], reflectedRadii[1], reflectedRadii[3], reflectedRadii[2]] = [
      reflectedRadii[1],
      reflectedRadii[0],
      reflectedRadii[2],
      reflectedRadii[3],
    ];
  if (reflectedRadii && transform.reflectY)
    [reflectedRadii[0], reflectedRadii[3], reflectedRadii[1], reflectedRadii[2]] = [
      reflectedRadii[3],
      reflectedRadii[0],
      reflectedRadii[2],
      reflectedRadii[1],
    ];
  return {
    ...node,
    width: node.width * Math.abs(scaleX),
    height: node.height * Math.abs(scaleY),
    live: normalizeLiveShape({
      ...node.live,
      cornerRadii: reflectedRadii,
      cornerTypes: types,
      rotation: (node.live?.rotation ?? 0) + (transform.rotate ?? 0),
    }),
  };
}

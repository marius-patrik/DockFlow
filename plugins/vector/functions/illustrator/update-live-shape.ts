import type { LiveShape } from './model';
import { normalizeLiveShape } from './normalize-live-shape';
import type { ShapeNode } from './shapes';
import { clamp } from './shapes-clamp';

/** Patch live parameters (widget/numeric edits); shape stays live. */
export function updateLiveShape(
  node: ShapeNode,
  patch: Partial<LiveShape> & { sides?: number | undefined },
): ShapeNode {
  const { sides, ...livePatch } = patch;
  let radii = livePatch.cornerRadii ?? node.live?.cornerRadii;
  if (radii && (livePatch.cornerRadiusLinked ?? node.live?.cornerRadiusLinked)) {
    const changed = radii.findIndex((r, i) => r !== node.live?.cornerRadii?.[i]);
    if (changed >= 0) {
      const changedRadius = radii[changed] ?? 0;
      radii = [changedRadius, changedRadius, changedRadius, changedRadius];
    }
  }
  return {
    ...node,
    sides: sides !== undefined ? clamp(Math.round(sides), 3, 1000) : node.sides,
    live: normalizeLiveShape({ ...node.live, ...livePatch, cornerRadii: radii }),
  };
}

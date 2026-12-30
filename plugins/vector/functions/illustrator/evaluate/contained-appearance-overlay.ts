import { type Appearance, nodeSubpaths } from '../model';
import type { Context, EvaluatedNode } from './evaluate-types';

/**
 * Group/layer appearance (§7): fill/stroke items targeted at a group
 * or layer paint over the union of the contained artwork, above the
 * contents, in stack order. Effects are stripped here — group effects
 * already map the contents (and this overlay) together below.
 */
export function containedAppearanceOverlay(
  entries: EvaluatedNode[],
  appearance: Appearance,
  opacity: number,
  id: string,
  name: string,
  ctx: Context,
): EvaluatedNode[] {
  const items = appearance.items.filter((item) => item.visible);
  if (items.length === 0 || entries.length === 0) return [];
  const subpaths = entries.flatMap((entry) => nodeSubpaths(entry.node));
  if (subpaths.length === 0) return [];
  return [
    {
      node: {
        kind: 'path',
        id,
        name,
        subpaths,
        fillRule: 'evenodd',
        appearance: { ...appearance, items, effects: undefined, opacity },
        visible: true,
        locked: false,
      },
      clipPolygons: ctx.clipPolygons,
      maskShapes: ctx.maskShapes,
      maskInvert: ctx.maskInvert,
      maskClip: ctx.maskClip,
    },
  ];
}

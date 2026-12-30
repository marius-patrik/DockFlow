import { type GuideDef, newId, type VectorNode } from './model';

/** Release Guides: path guides become path nodes again. */
export function nodesFromGuides(
  guides: GuideDef[],
  appearance: VectorNode['appearance'],
): VectorNode[] {
  return guides.flatMap((guide) =>
    guide.points && guide.points.length >= 2
      ? [
          {
            kind: 'path' as const,
            id: newId('path'),
            name: 'Released guide',
            subpaths: [
              { closed: guide.closed === true, anchors: guide.points.map((point) => ({ point })) },
            ],
            appearance,
            visible: true,
            locked: false,
          },
        ]
      : [],
  );
}

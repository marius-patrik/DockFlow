import { newId, solidPaint, strokeItem, type VectorDocument, type VectorNode } from './model';

/** Release Guides: guides become plain path artwork (locked guides stay). */
export function releaseGuides(doc: VectorDocument): VectorDocument {
  if (doc.viewPrefs.guidesLocked) return doc;
  const board = doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 };
  const paths: VectorNode[] = doc.guides.map((guide) => {
    const points =
      guide.points ??
      (guide.orientation === 'vertical'
        ? [
            { x: guide.position, y: board.y },
            { x: guide.position, y: board.y + board.height },
          ]
        : [
            { x: board.x, y: guide.position },
            { x: board.x + board.width, y: guide.position },
          ]);
    return {
      kind: 'path',
      id: newId('released-guide'),
      name: 'Released guide',
      subpaths: [{ closed: guide.closed ?? false, anchors: points.map((point) => ({ point })) }],
      appearance: { items: [strokeItem(solidPaint(doc.viewPrefs.guideColor), 0.75)], opacity: 1 },
      visible: true,
      locked: false,
    };
  });
  return { ...doc, guides: [], nodes: [...doc.nodes, ...paths] };
}

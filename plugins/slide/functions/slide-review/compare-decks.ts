import type { SlideDeck, SlideReviewRevision } from '../slide-model';

export function compareDecks(
  deck: SlideDeck,
  other: SlideDeck,
  author = '',
): SlideReviewRevision[] {
  const revisions: SlideReviewRevision[] = [];
  const max = Math.max(deck.slides.length, other.slides.length);
  for (let i = 0; i < max; i++) {
    const a = deck.slides[i];
    const b = other.slides[i];
    if (!a && b) {
      revisions.push({
        id: `rev-${i}-slide`,
        kind: 'slide',
        slideId: b.id,
        slideIndex: i,
        shapeId: '',
        before: '',
        after: `Slide added (${b.shapes.length} shapes)`,
        author,
        status: 'pending',
      });
      continue;
    }
    if (a && !b) {
      revisions.push({
        id: `rev-${i}-slide`,
        kind: 'slide',
        slideId: a.id,
        slideIndex: i,
        shapeId: '',
        before: `Slide removed (${a.shapes.length} shapes)`,
        after: '',
        author,
        status: 'pending',
      });
      continue;
    }
    if (!a || !b) continue;
    if (a.background !== b.background || a.layout !== b.layout)
      revisions.push({
        id: `rev-${i}-format`,
        kind: 'formatting',
        slideId: a.id,
        slideIndex: i,
        shapeId: '',
        before: `${a.layout} ${a.background}`,
        after: `${b.layout} ${b.background}`,
        author,
        status: 'pending',
      });
    const byId = new Map(b.shapes.map((s) => [s.id, s]));
    for (const shape of a.shapes) {
      const otherShape = byId.get(shape.id);
      if (!otherShape) {
        if (shape.text.trim())
          revisions.push({
            id: `rev-${i}-${shape.id}`,
            kind: 'deletion',
            slideId: a.id,
            slideIndex: i,
            shapeId: shape.id,
            before: shape.text.slice(0, 4_000),
            after: '',
            author,
            status: 'pending',
          });
      } else if (otherShape.text !== shape.text) {
        revisions.push({
          id: `rev-${i}-${shape.id}`,
          kind: otherShape.text ? 'insertion' : 'deletion',
          slideId: a.id,
          slideIndex: i,
          shapeId: shape.id,
          before: shape.text.slice(0, 4_000),
          after: otherShape.text.slice(0, 4_000),
          author,
          status: 'pending',
        });
      } else if (otherShape.color !== shape.color || otherShape.fontSize !== shape.fontSize) {
        revisions.push({
          id: `rev-${i}-${shape.id}`,
          kind: 'formatting',
          slideId: a.id,
          slideIndex: i,
          shapeId: shape.id,
          before: `${shape.color} ${shape.fontSize}pt`,
          after: `${otherShape.color} ${otherShape.fontSize}pt`,
          author,
          status: 'pending',
        });
      }
    }
    for (const shape of b.shapes)
      if (!a.shapes.some((s) => s.id === shape.id) && shape.text.trim())
        revisions.push({
          id: `rev-${i}-${shape.id}`,
          kind: 'insertion',
          slideId: a.id,
          slideIndex: i,
          shapeId: shape.id,
          before: '',
          after: shape.text.slice(0, 4_000),
          author,
          status: 'pending',
        });
  }
  return revisions.slice(0, 2_000);
}

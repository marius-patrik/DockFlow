export interface DiagramBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DiagramSnapGuide {
  axis: 'x' | 'y';
  position: number;
}

/** Alignment guides where the dragged box's edges/centre meet other boxes. */
export function diagramSnapGuides(
  dragged: DiagramBox,
  others: readonly DiagramBox[],
  threshold = 1,
): DiagramSnapGuide[] {
  const guides: DiagramSnapGuide[] = [];
  const seen = new Set<string>();
  const add = (axis: 'x' | 'y', position: number) => {
    const key = `${axis}:${position}`;
    if (!seen.has(key)) {
      seen.add(key);
      guides.push({ axis, position });
    }
  };
  const draggedX = [dragged.x, dragged.x + dragged.width / 2, dragged.x + dragged.width];
  const draggedY = [dragged.y, dragged.y + dragged.height / 2, dragged.y + dragged.height];
  for (const other of others) {
    for (const x of [other.x, other.x + other.width / 2, other.x + other.width]) {
      if (draggedX.some((value) => Math.abs(value - x) <= threshold)) add('x', x);
    }
    for (const y of [other.y, other.y + other.height / 2, other.y + other.height]) {
      if (draggedY.some((value) => Math.abs(value - y) <= threshold)) add('y', y);
    }
  }
  return guides;
}

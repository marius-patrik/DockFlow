/** Motion paths (slice 17): catalogue geometry in inches relative
 * to the shape origin, point editing, SVG path output. */
export function isClosedPathKind(kind: string): boolean {
  return [
    'path-circle',
    'path-square',
    'path-trapezoid',
    'path-heart',
    'path-diamond',
    'path-hexagon',
    'path-pentagon',
    'path-star',
    'path-loop',
    'path-figure-8',
  ].includes(kind);
}

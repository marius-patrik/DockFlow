/** Body-model edge key (crease pairs); net model uses edgeKey above. */
export const bodyEdgeKey = (a: number, b: number): string => (a < b ? `${a}:${b}` : `${b}:${a}`);

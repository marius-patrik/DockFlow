import type { Subpath, Vec } from './model';

export const ringsToSubpaths = (rings: Vec[][]): Subpath[] =>
  rings.map((ring) => ({ closed: true, anchors: ring.map((point) => ({ point })) }));

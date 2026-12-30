export type SketchPoint = [number, number];

export interface SketchProfile {
  entityIndexes: number[];
  closed: boolean;
  /** Signed area (shoelace over endpoints + arc mids); 0 when open. */
  area: number;
  /** Nesting depth: 0 outer, 1 island/hole, … */
  depth: number;
}

export interface SketchHealth {
  profiles: SketchProfile[];
  openEnds: SketchPoint[];
  tinyEntities: number[];
  duplicatePairs: Array<[number, number]>;
  selfIntersections: Array<{ a: number; b: number; point: SketchPoint }>;
  totalLength: number;
}

import type { Vec, WidthPoint } from '../model';

export interface PathSample {
  point: Vec;
  tangent: Vec;
  normal: Vec;
  /** Arc length from the subpath start. */
  distance: number;
  /** 0..1 along the subpath. */
  t: number;
}

/** Built-in width profiles (§9/§11 preset list). */
export const WIDTH_PROFILES: { name: string; points: WidthPoint[] }[] = [
  { name: 'Uniform', points: [] },
  {
    name: 'Width Profile 1',
    points: [
      { position: 0, width: 0 },
      { position: 0.5, width: 12 },
      { position: 1, width: 0 },
    ],
  },
  {
    name: 'Width Profile 2',
    points: [
      { position: 0, width: 12 },
      { position: 1, width: 0 },
    ],
  },
  {
    name: 'Width Profile 3',
    points: [
      { position: 0, width: 0 },
      { position: 1, width: 12 },
    ],
  },
  {
    name: 'Width Profile 4',
    points: [
      { position: 0, width: 2 },
      { position: 0.25, width: 12 },
      { position: 0.75, width: 12 },
      { position: 1, width: 2 },
    ],
  },
  {
    name: 'Width Profile 5',
    points: [
      { position: 0, width: 10 },
      { position: 0.5, width: 2 },
      { position: 1, width: 10 },
    ],
  },
];

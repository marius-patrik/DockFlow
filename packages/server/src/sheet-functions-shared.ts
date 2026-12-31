export type FnValue = string | number | boolean | null;

export type Cx = { re: number; im: number };

export const CONVERT: Record<string, [string, number]> = {
  m: ['len', 1],
  km: ['len', 1000],
  cm: ['len', 0.01],
  mm: ['len', 0.001],
  in: ['len', 0.0254],
  ft: ['len', 0.3048],
  yd: ['len', 0.9144],
  mi: ['len', 1609.344],
  g: ['mass', 1],
  kg: ['mass', 1000],
  lbm: ['mass', 453.59237],
  ozm: ['mass', 28.349523125],
  sec: ['time', 1],
  mn: ['time', 60],
  hr: ['time', 3600],
  day: ['time', 86400],
  yr: ['time', 31557600],
  l: ['vol', 1],
  ml: ['vol', 0.001],
  gal: ['vol', 3.785411784],
  Pa: ['press', 1],
  atm: ['press', 101325],
  mmHg: ['press', 133.322387415],
  J: ['energy', 1],
  cal: ['energy', 4.1868],
  Wh: ['energy', 3600],
  W: ['power', 1],
  HP: ['power', 745.699871582],
};

/** Arguments handed to each extended-function section handler. */
export interface ExtendedFunctionArgs {
  name: string;
  values: FnValue[];
  grids: FnValue[][][];
  scalars: FnValue[];
  xs: number[];
  a: FnValue | undefined;
  b: FnValue | undefined;
}

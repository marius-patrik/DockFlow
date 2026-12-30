export interface Matrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export type AlignMode = 'left' | 'centre-x' | 'right' | 'top' | 'centre-y' | 'bottom';

export interface TransformEachOptions {
  dx?: number | undefined;
  dy?: number | undefined;
  scaleX?: number | undefined; // percent, 100 = unchanged
  scaleY?: number | undefined;
  rotate?: number | undefined; // degrees
  reflectX?: boolean | undefined;
  reflectY?: boolean | undefined;
  random?: boolean | undefined;
  seed?: number | undefined;
}

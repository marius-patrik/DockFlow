import { cellToText } from './sheet-criteria';
import { FormulaError } from './sheet-formula-parser';

/** Shared helpers for the extended sheet function library
 * (see sheet-functions.ts). */

export type FnValue = string | number | boolean | null;

export const n = (v: FnValue | undefined): number => {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const x = Number(v);
  if (Number.isNaN(x)) throw new FormulaError('#VALUE!');
  return x;
};
export const nums = (vs: FnValue[]) => vs.filter((v): v is number => typeof v === 'number');
export const text = (v: FnValue | undefined) => cellToText(v ?? null);
export const div0 = () => {
  throw new FormulaError('#DIV/0!');
};
export const mean = (xs: number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : div0();
export const fact = (x: number): number => {
  if (x < 0) throw new FormulaError('#NUM!');
  let r = 1;
  for (let i = 2; i <= Math.trunc(x); i++) r *= i;
  return r;
};
export const gcd2 = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd2(b, a % b));
export function percentile(xs: number[], k: number, exc: boolean): number {
  if (!xs.length || k < 0 || k > 1) throw new FormulaError('#NUM!');
  const s = [...xs].sort((a, b) => a - b);
  const rank = exc ? k * (s.length + 1) : k * (s.length - 1);
  const lo = exc ? Math.floor(rank) - 1 : Math.floor(rank);
  const frac = exc ? rank - Math.floor(rank) : rank - lo;
  if (lo < 0 || lo >= s.length) throw new FormulaError('#NUM!');
  const hi = Math.min(lo + 1, s.length - 1);
  return (s[lo] ?? 0) + frac * ((s[hi] ?? 0) - (s[lo] ?? 0));
}
export function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return x < 0 ? -y : y;
}
type Cx = { re: number; im: number };
export const parseCx = (v: FnValue | undefined): Cx => {
  if (typeof v === 'number') return { re: v, im: 0 };
  const s = text(v).replace(/\s/g, '');
  const m = s.match(/^([+-]?[\d.]+)?([+-][\d.]+)?[ij]$/);
  if (m) return { re: m[1] ? Number(m[1]) : 0, im: m[2] ? Number(m[2]) : 1 };
  const r = Number(s);
  if (Number.isNaN(r)) throw new FormulaError('#VALUE!');
  return { re: r, im: 0 };
};
export const fmtCx = (c: Cx): string => {
  const re = Math.round(c.re * 1e12) / 1e12;
  const im = Math.round(c.im * 1e12) / 1e12;
  if (im === 0) return String(re);
  if (re === 0) return `${im}i`;
  return `${re}${im < 0 ? '-' : '+'}${Math.abs(im)}i`;
};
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

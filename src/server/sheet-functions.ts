import {
  cellToText,
  dateToExcelSerial,
  excelSerialToDate,
  matchesCriteria,
} from './sheet-criteria';
import { confidenceHalfWidth, etsStat, forecastAt, resolveFit } from './sheet-forecast';
import { FormulaError } from './sheet-formula-parser';

/**
 * Extended Excel function library (docs/plans/sheet-functions.md).
 * Pure evaluator for names the core switch in sheet-calc.ts does not
 * handle; returns undefined for unknown names so the caller can raise
 * #NAME?. Grids are per-argument 2-D values for matrix/database fns.
 */
export type FnValue = string | number | boolean | null;

const n = (v: FnValue | undefined): number => {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const x = Number(v);
  if (Number.isNaN(x)) throw new FormulaError('#VALUE!');
  return x;
};
const nums = (vs: FnValue[]) => vs.filter((v): v is number => typeof v === 'number');
const text = (v: FnValue | undefined) => cellToText(v ?? null);
const div0 = () => {
  throw new FormulaError('#DIV/0!');
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : div0());
const fact = (x: number): number => {
  if (x < 0) throw new FormulaError('#NUM!');
  let r = 1;
  for (let i = 2; i <= Math.trunc(x); i++) r *= i;
  return r;
};
const gcd2 = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd2(b, a % b));
function percentile(xs: number[], k: number, exc: boolean): number {
  if (!xs.length || k < 0 || k > 1) throw new FormulaError('#NUM!');
  const s = [...xs].sort((a, b) => a - b);
  const rank = exc ? k * (s.length + 1) : k * (s.length - 1);
  const lo = exc ? Math.floor(rank) - 1 : Math.floor(rank);
  const frac = exc ? rank - Math.floor(rank) : rank - lo;
  if (lo < 0 || lo >= s.length) throw new FormulaError('#NUM!');
  const hi = Math.min(lo + 1, s.length - 1);
  return s[lo] + frac * (s[hi] - s[lo]);
}
function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return x < 0 ? -y : y;
}
type Cx = { re: number; im: number };
const parseCx = (v: FnValue | undefined): Cx => {
  if (typeof v === 'number') return { re: v, im: 0 };
  const s = text(v).replace(/\s/g, '');
  const m = s.match(/^([+-]?[\d.]+)?([+-][\d.]+)?[ij]$/);
  if (m) return { re: m[1] ? Number(m[1]) : 0, im: m[2] ? Number(m[2]) : 1 };
  const r = Number(s);
  if (Number.isNaN(r)) throw new FormulaError('#VALUE!');
  return { re: r, im: 0 };
};
const fmtCx = (c: Cx): string => {
  const re = Math.round(c.re * 1e12) / 1e12;
  const im = Math.round(c.im * 1e12) / 1e12;
  if (im === 0) return String(re);
  if (re === 0) return `${im}i`;
  return `${re}${im < 0 ? '-' : '+'}${Math.abs(im)}i`;
};
const CONVERT: Record<string, [string, number]> = {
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

export function evaluateExtendedFunction(
  name: string,
  values: FnValue[],
  grids: FnValue[][][],
  scalars: FnValue[] = [],
): FnValue | undefined {
  const xs = nums(values);
  const a = scalars[0] ?? values[0];
  const b = scalars[1] ?? values[1];
  switch (name) {
    // Math & Trig
    case 'SUMSQ':
      return xs.reduce((s, x) => s + x * x, 0);
    case 'SUMX2MY2':
    case 'SUMX2PY2':
    case 'SUMXMY2': {
      const g1 = nums(grids[0]?.flat() ?? []);
      const g2 = nums(grids[1]?.flat() ?? []);
      let s = 0;
      for (let i = 0; i < Math.min(g1.length, g2.length); i++)
        s +=
          name === 'SUMX2MY2'
            ? g1[i] ** 2 - g2[i] ** 2
            : name === 'SUMX2PY2'
              ? g1[i] ** 2 + g2[i] ** 2
              : (g1[i] - g2[i]) ** 2;
      return s;
    }
    case 'SUBTOTAL':
    case 'AGGREGATE': {
      const code = Math.trunc(n(a)) % 100;
      const rest = nums(values.slice(name === 'AGGREGATE' ? 2 : 1));
      switch (code) {
        case 1:
          return mean(rest);
        case 2:
          return rest.length;
        case 3:
          return values.slice(1).filter((v) => v !== null && v !== '').length;
        case 4:
          return rest.length ? Math.max(...rest) : 0;
        case 5:
          return rest.length ? Math.min(...rest) : 0;
        case 6:
          return rest.reduce((p, x) => p * x, 1);
        case 7:
        case 8: {
          const m = mean(rest);
          if (rest.length < (code === 7 ? 2 : 1)) div0();
          return Math.sqrt(
            rest.reduce((s, x) => s + (x - m) ** 2, 0) / (rest.length - (code === 7 ? 1 : 0)),
          );
        }
        case 9:
          return rest.reduce((s, x) => s + x, 0);
        case 10:
        case 11: {
          const m = mean(rest);
          if (rest.length < (code === 10 ? 2 : 1)) div0();
          return rest.reduce((s, x) => s + (x - m) ** 2, 0) / (rest.length - (code === 10 ? 1 : 0));
        }
        default:
          throw new FormulaError('#VALUE!');
      }
    }
    case 'MROUND': {
      const m = n(b);
      if (m === 0) return 0;
      if (Math.sign(n(a)) !== Math.sign(m) && n(a) !== 0) throw new FormulaError('#NUM!');
      return Math.round(n(a) / m) * m;
    }
    case 'CEILING':
    case 'CEILING.MATH':
    case 'CEILING.PRECISE': {
      const sig = Math.abs(n(b ?? 1)) || 1;
      return Math.ceil(n(a) / sig) * sig;
    }
    case 'FLOOR':
    case 'FLOOR.MATH':
    case 'FLOOR.PRECISE': {
      const sig = Math.abs(n(b ?? 1)) || 1;
      return Math.floor(n(a) / sig) * sig;
    }
    case 'EVEN':
      return Math.sign(n(a)) * Math.ceil(Math.abs(n(a)) / 2) * 2;
    case 'ODD': {
      const x = Math.ceil(Math.abs(n(a)));
      return Math.sign(n(a) || 1) * (x % 2 === 0 ? x + 1 : x);
    }
    case 'QUOTIENT':
      return n(b) === 0 ? div0() : Math.trunc(n(a) / n(b));
    case 'GCD':
      return xs.reduce((g, x) => gcd2(g, Math.trunc(x)), 0);
    case 'LCM':
      return xs.reduce(
        (l, x) => (x === 0 ? 0 : Math.abs(l * Math.trunc(x)) / gcd2(l, Math.trunc(x))),
        1,
      );
    case 'FACT':
      return fact(n(a));
    case 'FACTDOUBLE': {
      let r = 1;
      for (let i = Math.trunc(n(a)); i > 1; i -= 2) r *= i;
      return r;
    }
    case 'COMBIN':
      return fact(n(a)) / (fact(n(b)) * fact(n(a) - n(b)));
    case 'COMBINA':
      return fact(n(a) + n(b) - 1) / (fact(n(b)) * fact(n(a) - 1));
    case 'PERMUT':
      return fact(n(a)) / fact(n(a) - n(b));
    case 'PERMUTATIONA':
      return n(a) ** n(b);
    case 'MULTINOMIAL':
      return fact(xs.reduce((s, x) => s + x, 0)) / xs.reduce((p, x) => p * fact(x), 1);
    case 'SQRTPI':
      return Math.sqrt(Math.PI * n(a));
    case 'ASIN':
      return Math.asin(n(a));
    case 'ACOS':
      return Math.acos(n(a));
    case 'ATAN':
      return Math.atan(n(a));
    case 'ATAN2':
      return Math.atan2(n(b), n(a));
    case 'SINH':
      return Math.sinh(n(a));
    case 'COSH':
      return Math.cosh(n(a));
    case 'TANH':
      return Math.tanh(n(a));
    case 'ASINH':
      return Math.asinh(n(a));
    case 'ACOSH':
      return Math.acosh(n(a));
    case 'ATANH':
      return Math.atanh(n(a));
    case 'SEC':
      return 1 / Math.cos(n(a));
    case 'CSC':
      return 1 / Math.sin(n(a));
    case 'COT':
      return 1 / Math.tan(n(a));
    case 'SECH':
      return 1 / Math.cosh(n(a));
    case 'CSCH':
      return 1 / Math.sinh(n(a));
    case 'COTH':
      return 1 / Math.tanh(n(a));
    case 'MDETERM': {
      const g = grids[0] ?? [];
      if (g.length !== (g[0]?.length ?? 0)) throw new FormulaError('#VALUE!');
      const det = (m: number[][]): number =>
        m.length === 1
          ? m[0][0]
          : m[0].reduce(
              (s, v, j) =>
                s + (j % 2 ? -1 : 1) * v * det(m.slice(1).map((r) => r.filter((_, c) => c !== j))),
              0,
            );
      return det(g.map((r) => r.map((v) => n(v))));
    }
    case 'MMULT': {
      const g1 = grids[0] ?? [];
      const g2 = grids[1] ?? [];
      // Scalar result = top-left of product (no spill yet).
      return (g1[0] ?? []).reduce<number>((s, v, k) => s + n(v) * n(g2[k]?.[0]), 0);
    }
    case 'MINVERSE':
    case 'MUNIT': {
      // Scalar result = top-left element (no spill yet).
      if (name === 'MUNIT') return 1;
      const g = (grids[0] ?? []).map((r) => r.map((v) => n(v)));
      if (g.length === 1) return 1 / g[0][0];
      if (g.length === 2) {
        const d = g[0][0] * g[1][1] - g[0][1] * g[1][0];
        if (d === 0) throw new FormulaError('#NUM!');
        return g[1][1] / d;
      }
      throw new FormulaError('#VALUE!');
    }
    case 'ROMAN': {
      let x = Math.trunc(n(a));
      if (x < 0 || x > 3999) throw new FormulaError('#VALUE!');
      const table: [number, string][] = [
        [1000, 'M'],
        [900, 'CM'],
        [500, 'D'],
        [400, 'CD'],
        [100, 'C'],
        [90, 'XC'],
        [50, 'L'],
        [40, 'XL'],
        [10, 'X'],
        [9, 'IX'],
        [5, 'V'],
        [4, 'IV'],
        [1, 'I'],
      ];
      let s = '';
      for (const [v, r] of table)
        while (x >= v) {
          s += r;
          x -= v;
        }
      return s;
    }
    case 'ARABIC': {
      const vals: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
      const s = text(a).toUpperCase();
      let total = 0;
      for (let i = 0; i < s.length; i++) {
        const v = vals[s[i]];
        if (!v) throw new FormulaError('#VALUE!');
        total += v < (vals[s[i + 1]] ?? 0) ? -v : v;
      }
      return total;
    }
    case 'BASE':
      return Math.trunc(n(a))
        .toString(Math.trunc(n(b)))
        .toUpperCase()
        .padStart(Math.trunc(n(scalars[2] ?? values[2] ?? 0)), '0');
    case 'DECIMAL': {
      const v = parseInt(text(a), Math.trunc(n(b)));
      if (Number.isNaN(v)) throw new FormulaError('#NUM!');
      return v;
    }
    // Statistical
    case 'AVERAGEA': {
      const vs = values.filter((v) => v !== null && v !== '');
      if (!vs.length) div0();
      return (
        vs.reduce(
          (s: number, v) =>
            s + (typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 1 : 0) : 0),
          0,
        ) / vs.length
      );
    }
    case 'GEOMEAN':
      return xs.length ? Math.exp(mean(xs.map(Math.log))) : div0();
    case 'HARMEAN':
      return xs.length ? xs.length / xs.reduce((s, x) => s + 1 / x, 0) : div0();
    case 'TRIMMEAN': {
      const s = [...nums(grids[0]?.flat() ?? [])].sort((p, q) => p - q);
      const cut = Math.floor((s.length * n(b)) / 2);
      return mean(s.slice(cut, s.length - cut));
    }
    case 'MAXA':
    case 'MINA': {
      const vs = values.map((v) =>
        typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 1 : 0) : 0,
      );
      return vs.length ? (name === 'MAXA' ? Math.max(...vs) : Math.min(...vs)) : 0;
    }
    case 'RANK':
    case 'RANK.EQ':
    case 'RANK.AVG': {
      const pool = nums(grids[1]?.flat() ?? []);
      const desc = n(scalars[2] ?? 0) === 0;
      const better = pool.filter((x) => (desc ? x > n(a) : x < n(a))).length;
      const ties = pool.filter((x) => x === n(a)).length;
      return name === 'RANK.AVG' ? better + (ties + 1) / 2 : better + 1;
    }
    case 'PERCENTILE':
    case 'PERCENTILE.INC':
      return percentile(nums(grids[0]?.flat() ?? []), n(b), false);
    case 'PERCENTILE.EXC':
      return percentile(nums(grids[0]?.flat() ?? []), n(b), true);
    case 'QUARTILE':
    case 'QUARTILE.INC':
      return percentile(nums(grids[0]?.flat() ?? []), Math.trunc(n(b)) / 4, false);
    case 'QUARTILE.EXC':
      return percentile(nums(grids[0]?.flat() ?? []), Math.trunc(n(b)) / 4, true);
    case 'PERCENTRANK':
    case 'PERCENTRANK.INC':
    case 'PERCENTRANK.EXC': {
      const pool = nums(grids[0]?.flat() ?? []);
      if (!pool.length) throw new FormulaError('#N/A');
      const below = pool.filter((x) => x < n(b)).length;
      const equal = pool.filter((x) => x === n(b)).length;
      const r = (below + Math.max(equal - 1, 0) / 2) / Math.max(pool.length - 1, 1);
      const sig = Math.trunc(n(scalars[2] ?? values[2] ?? 3));
      return Math.trunc(r * 10 ** sig) / 10 ** sig;
    }
    case 'DEVSQ': {
      const m = mean(xs);
      return xs.reduce((s, x) => s + (x - m) ** 2, 0);
    }
    case 'AVEDEV': {
      const m = mean(xs);
      return mean(xs.map((x) => Math.abs(x - m)));
    }
    case 'SKEW':
    case 'SKEW.P': {
      const m = mean(xs);
      const sd = Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length);
      if (!sd) div0();
      const base = mean(xs.map((x) => ((x - m) / sd) ** 3));
      return name === 'SKEW.P'
        ? base
        : (base * xs.length ** 2) / ((xs.length - 1) * (xs.length - 2));
    }
    case 'KURT': {
      const m = mean(xs);
      const sd = Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length);
      if (!sd || xs.length < 4) div0();
      const k = xs.length;
      return (
        ((k * (k + 1)) / ((k - 1) * (k - 2) * (k - 3))) *
          xs.reduce((s, x) => s + ((x - m) / sd) ** 4, 0) -
        (3 * (k - 1) ** 2) / ((k - 2) * (k - 3))
      );
    }
    case 'FORECAST.ETS':
    case 'FORECAST.ETS.CONFINT':
    case 'FORECAST.ETS.SEASONALITY':
    case 'FORECAST.ETS.STAT': {
      // Excel order: ETS(target, values, timeline, [seasonality],
      // [completion], [aggregation]); CONFINT(target, values, timeline,
      // [confidence], [seasonality], [completion], [aggregation]);
      // SEASONALITY(values, timeline, [completion], [aggregation]);
      // STAT(values, timeline, statType, [seasonality], [completion],
      // [aggregation]).
      const hasTarget = name === 'FORECAST.ETS' || name === 'FORECAST.ETS.CONFINT';
      const valuesGrid = (grids[hasTarget ? 1 : 0]?.flat() ?? []).map((v) =>
        typeof v === 'number' ? v : null,
      );
      const timelineGrid = (grids[hasTarget ? 2 : 1]?.flat() ?? []).map((v) =>
        typeof v === 'number' ? v : Number.NaN,
      );
      const opt = (index: number, fallback: number) =>
        scalars[index] === undefined || scalars[index] === null ? fallback : n(scalars[index]);
      try {
        if (name === 'FORECAST.ETS.SEASONALITY') {
          const { fit } = resolveFit(timelineGrid, valuesGrid, {
            seasonality: 1,
            dataCompletion: opt(2, 1),
            aggregation: opt(3, 1),
          });
          return fit.period;
        }
        if (name === 'FORECAST.ETS.STAT') {
          const { series, fit } = resolveFit(timelineGrid, valuesGrid, {
            seasonality: opt(3, 1),
            dataCompletion: opt(4, 1),
            aggregation: opt(5, 1),
          });
          return etsStat(fit, series, n(scalars[2]));
        }
        const isConfint = name === 'FORECAST.ETS.CONFINT';
        const { series, fit } = resolveFit(timelineGrid, valuesGrid, {
          seasonality: opt(isConfint ? 4 : 3, 1),
          dataCompletion: opt(isConfint ? 5 : 4, 1),
          aggregation: opt(isConfint ? 6 : 5, 1),
        });
        const target = n(scalars[0]);
        if (!isConfint) return forecastAt(fit, series, target);
        const horizon = Math.max(1, Math.round((target - fit.lastTimeline) / fit.step));
        return confidenceHalfWidth(fit, horizon, opt(3, 0.95));
      } catch (error) {
        if (error instanceof FormulaError) throw error;
        throw new FormulaError('#VALUE!');
      }
    }
    case 'CORREL':
    case 'PEARSON':
    case 'RSQ':
    case 'SLOPE':
    case 'INTERCEPT':
    case 'STEYX':
    case 'COVARIANCE.S':
    case 'COVARIANCE.P':
    case 'FORECAST':
    case 'FORECAST.LINEAR': {
      const ys = nums(grids[name.startsWith('FORECAST') ? 1 : 0]?.flat() ?? []);
      const xsv = nums(grids[name.startsWith('FORECAST') ? 2 : 1]?.flat() ?? []);
      const len = Math.min(ys.length, xsv.length);
      if (!len) div0();
      const my = mean(ys.slice(0, len));
      const mx = mean(xsv.slice(0, len));
      let sxy = 0,
        sxx = 0,
        syy = 0;
      for (let i = 0; i < len; i++) {
        sxy += (xsv[i] - mx) * (ys[i] - my);
        sxx += (xsv[i] - mx) ** 2;
        syy += (ys[i] - my) ** 2;
      }
      if (name === 'COVARIANCE.P') return sxy / len;
      if (name === 'COVARIANCE.S') return len < 2 ? div0() : sxy / (len - 1);
      if (!sxx) div0();
      const slope = sxy / sxx;
      if (name === 'SLOPE') return slope;
      if (name === 'INTERCEPT') return my - slope * mx;
      if (name.startsWith('FORECAST')) return my + slope * (n(a) - mx);
      if (!syy) div0();
      const r = sxy / Math.sqrt(sxx * syy);
      if (name === 'RSQ') return r * r;
      if (name === 'STEYX') return Math.sqrt(Math.max(syy - slope * sxy, 0) / Math.max(len - 2, 1));
      return r;
    }
    // Text
    case 'TEXTBEFORE':
    case 'TEXTAFTER': {
      const s = text(a);
      const d = text(b);
      const idx = name === 'TEXTBEFORE' ? s.indexOf(d) : s.lastIndexOf(d);
      if (idx < 0) throw new FormulaError('#N/A');
      return name === 'TEXTBEFORE' ? s.slice(0, idx) : s.slice(idx + d.length);
    }
    case 'TEXTSPLIT': {
      const parts = text(a).split(text(b));
      return parts[0] ?? '';
    }
    case 'NUMBERVALUE': {
      const dec = text(b ?? '.') || '.';
      const grp = text(scalars[2] ?? values[2] ?? ',') || ',';
      const v = Number(text(a).split(grp).join('').replace(dec, '.').replace(/%$/, ''));
      if (Number.isNaN(v)) throw new FormulaError('#VALUE!');
      return text(a).endsWith('%') ? v / 100 : v;
    }
    case 'DOLLAR':
      return `$${n(a).toFixed(Math.trunc(n(b ?? 2)))}`;
    case 'FIXED':
      return n(a).toFixed(Math.trunc(n(b ?? 2)));
    case 'CLEAN':
      return [...text(a)].filter((c) => c.charCodeAt(0) >= 32).join('');
    case 'CHAR':
      return String.fromCharCode(Math.trunc(n(a)));
    case 'CODE':
      return text(a).charCodeAt(0) || 0;
    case 'UNICHAR':
      return String.fromCodePoint(Math.trunc(n(a)));
    case 'UNICODE':
      return text(a).codePointAt(0) ?? 0;
    case 'T':
      return typeof a === 'string' ? a : '';
    case 'REGEXTEST':
      return new RegExp(text(b)).test(text(a));
    case 'REGEXEXTRACT': {
      const m = text(a).match(new RegExp(text(b)));
      if (!m) throw new FormulaError('#N/A');
      return m[1] ?? m[0];
    }
    case 'REGEXREPLACE':
      return text(a).replace(new RegExp(text(b), 'g'), text(scalars[2] ?? values[2]));
    // Date & Time
    case 'DATEVALUE': {
      const d = new Date(`${text(a)}T00:00:00Z`);
      if (Number.isNaN(d.getTime())) throw new FormulaError('#VALUE!');
      return dateToExcelSerial(d);
    }
    case 'TIMEVALUE': {
      const m = text(a).match(/(\d+):(\d+)(?::(\d+))?/);
      if (!m) throw new FormulaError('#VALUE!');
      return (Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0)) / 86400;
    }
    case 'WEEKNUM': {
      const d = excelSerialToDate(n(a));
      const start = Date.UTC(d.getUTCFullYear(), 0, 1);
      return Math.ceil(((d.getTime() - start) / 86400000 + new Date(start).getUTCDay() + 1) / 7);
    }
    case 'ISOWEEKNUM': {
      const d = excelSerialToDate(n(a));
      const day = (d.getUTCDay() + 6) % 7;
      d.setUTCDate(d.getUTCDate() - day + 3);
      const firstThu = Date.UTC(d.getUTCFullYear(), 0, 4);
      return (
        1 +
        Math.round(
          ((d.getTime() - firstThu) / 86400000 - 3 + ((new Date(firstThu).getUTCDay() + 6) % 7)) /
            7,
        )
      );
    }
    case 'DATEDIF': {
      const s = excelSerialToDate(n(a));
      const e = excelSerialToDate(n(b));
      const unit = text(scalars[2] ?? values[2]).toUpperCase();
      if (unit === 'D') return Math.trunc(n(b)) - Math.trunc(n(a));
      if (unit === 'M')
        return (
          (e.getUTCFullYear() - s.getUTCFullYear()) * 12 +
          e.getUTCMonth() -
          s.getUTCMonth() -
          (e.getUTCDate() < s.getUTCDate() ? 1 : 0)
        );
      if (unit === 'Y')
        return (
          e.getUTCFullYear() -
          s.getUTCFullYear() -
          (e.getUTCMonth() < s.getUTCMonth() ||
          (e.getUTCMonth() === s.getUTCMonth() && e.getUTCDate() < s.getUTCDate())
            ? 1
            : 0)
        );
      throw new FormulaError('#VALUE!');
    }
    case 'YEARFRAC':
      return (n(b) - n(a)) / 365;
    case 'DAYS360': {
      const s = excelSerialToDate(n(a));
      const e = excelSerialToDate(n(b));
      return (
        (e.getUTCFullYear() - s.getUTCFullYear()) * 360 +
        (e.getUTCMonth() - s.getUTCMonth()) * 30 +
        Math.min(e.getUTCDate(), 30) -
        Math.min(s.getUTCDate(), 30)
      );
    }
    case 'NETWORKDAYS':
    case 'NETWORKDAYS.INTL':
    case 'WORKDAY':
    case 'WORKDAY.INTL': {
      const holidays = new Set(nums(grids[2]?.flat() ?? []).map(Math.trunc));
      const weekend =
        name.endsWith('INTL') && typeof b === 'string'
          ? new Set([...b].map((c, i) => (c === '1' ? (i + 1) % 7 : -1)).filter((x) => x >= 0))
          : new Set([0, 6]);
      const isWork = (serial: number) =>
        !weekend.has(excelSerialToDate(serial).getUTCDay()) && !holidays.has(Math.trunc(serial));
      if (name.startsWith('NETWORKDAYS')) {
        let count = 0;
        for (let s = Math.trunc(n(a)); s <= Math.trunc(n(b)); s++) if (isWork(s)) count++;
        return count;
      }
      let remaining = Math.trunc(n(b));
      let cur = Math.trunc(n(a));
      const step = remaining >= 0 ? 1 : -1;
      while (remaining !== 0) {
        cur += step;
        if (isWork(cur)) remaining -= step;
      }
      return cur;
    }
    // Lookup
    case 'LOOKUP': {
      const keys = grids[1]?.flat() ?? [];
      const vals = grids[2]?.flat() ?? keys;
      let best = -1;
      keys.forEach((k, i) => {
        if (typeof k === 'number' && typeof a === 'number' && k <= a) best = i;
      });
      if (best < 0) throw new FormulaError('#N/A');
      return vals[best] ?? null;
    }
    case 'ROWS':
      return grids[0]?.length ?? 1;
    case 'COLUMNS':
      return grids[0]?.[0]?.length ?? 1;
    case 'ADDRESS': {
      let col = Math.trunc(n(b));
      let letters = '';
      while (col > 0) {
        letters = String.fromCharCode(65 + ((col - 1) % 26)) + letters;
        col = Math.floor((col - 1) / 26);
      }
      return `${letters}${Math.trunc(n(a))}`;
    }
    case 'HYPERLINK':
      return text(b ?? a);
    // Financial
    case 'PV':
    case 'FV':
    case 'PMT':
    case 'NPER': {
      const r = n(a);
      const nper = n(b);
      if (name === 'PV') {
        const pmt = n(values[2]);
        const fv = n(values[3] ?? 0);
        return r === 0
          ? -(fv + pmt * nper)
          : -(fv / (1 + r) ** nper + pmt * ((1 - (1 + r) ** -nper) / r));
      }
      if (name === 'FV') {
        const pmt = n(values[2]);
        const pv = n(values[3] ?? 0);
        return r === 0
          ? -(pv + pmt * nper)
          : -(pv * (1 + r) ** nper + pmt * (((1 + r) ** nper - 1) / r));
      }
      if (name === 'PMT') {
        const pv = n(values[2]);
        const fv = n(values[3] ?? 0);
        return r === 0
          ? -(pv + fv) / nper
          : -(r * (fv + pv * (1 + r) ** nper)) / ((1 + r) ** nper - 1);
      }
      const pmt = n(values[2]);
      const pv = n(values[3] ?? 0);
      const fv = n(values[4] ?? 0);
      if (r === 0) return pmt === 0 ? div0() : -(pv + fv) / pmt;
      return Math.log((pmt - fv * r) / (pmt + pv * r)) / Math.log(1 + r);
    }
    case 'IPMT':
    case 'PPMT': {
      const r = n(a);
      const per = Math.trunc(n(b));
      const nper = n(values[2]);
      const pv = n(values[3]);
      const pmt = r === 0 ? -pv / nper : -(r * pv * (1 + r) ** nper) / ((1 + r) ** nper - 1);
      let bal = pv;
      for (let i = 1; i < per; i++) bal += bal * r + pmt;
      const interest = -bal * r;
      return name === 'IPMT' ? interest : pmt - interest;
    }
    case 'RATE': {
      const nper = n(a);
      const pmt = n(b);
      const pv = n(values[2]);
      const fv = n(values[3] ?? 0);
      let r = 0.1;
      for (let i = 0; i < 100; i++) {
        const f = pv * (1 + r) ** nper + pmt * (((1 + r) ** nper - 1) / r) + fv;
        const d =
          pv * nper * (1 + r) ** (nper - 1) +
          pmt * ((nper * (1 + r) ** (nper - 1) * r - ((1 + r) ** nper - 1)) / r ** 2);
        const next = r - f / d;
        if (Math.abs(next - r) < 1e-10) return next;
        r = next;
      }
      return r;
    }
    case 'NPV': {
      const r = n(a);
      return nums(values.slice(1)).reduce((s, cf, i) => s + cf / (1 + r) ** (i + 1), 0);
    }
    case 'IRR':
    case 'MIRR': {
      const cfs = nums(grids[0]?.flat() ?? []);
      if (name === 'MIRR') {
        const fin = n(b);
        const rein = n(values[2]);
        const pos = cfs.reduce(
          (s, cf, i) => s + (cf > 0 ? cf * (1 + rein) ** (cfs.length - 1 - i) : 0),
          0,
        );
        const neg = cfs.reduce((s, cf, i) => s + (cf < 0 ? cf / (1 + fin) ** i : 0), 0);
        if (!neg) div0();
        return (pos / -neg) ** (1 / (cfs.length - 1)) - 1;
      }
      let r = typeof b === 'number' ? b : 0.1;
      for (let i = 0; i < 200; i++) {
        const f = cfs.reduce((s, cf, t) => s + cf / (1 + r) ** t, 0);
        const d = cfs.reduce((s, cf, t) => s - (t * cf) / (1 + r) ** (t + 1), 0);
        if (!d) break;
        const next = r - f / d;
        if (Math.abs(next - r) < 1e-10) return next;
        r = next;
      }
      return r;
    }
    case 'CUMIPMT':
    case 'CUMPRINC': {
      const r = n(a);
      const nper = n(b);
      const pv = n(values[2]);
      const start = Math.trunc(n(values[3]));
      const end = Math.trunc(n(values[4]));
      const pmt = r === 0 ? -pv / nper : -(r * pv * (1 + r) ** nper) / ((1 + r) ** nper - 1);
      let bal = pv;
      let total = 0;
      for (let i = 1; i <= end; i++) {
        const interest = -bal * r;
        if (i >= start) total += name === 'CUMIPMT' ? interest : pmt - interest;
        bal += bal * r + pmt;
      }
      return total;
    }
    case 'EFFECT':
      return (1 + n(a) / n(b)) ** n(b) - 1;
    case 'NOMINAL':
      return n(b) * ((1 + n(a)) ** (1 / n(b)) - 1);
    case 'DOLLARDE': {
      const frac = Math.trunc(n(b));
      const whole = Math.trunc(n(a));
      return whole + ((n(a) - whole) * 100) / frac;
    }
    case 'DOLLARFR': {
      const frac = Math.trunc(n(b));
      const whole = Math.trunc(n(a));
      return whole + ((n(a) - whole) * frac) / 100;
    }
    case 'SLN':
      return (n(a) - n(b)) / n(values[2]);
    case 'SYD': {
      const life = n(values[2]);
      const per = n(values[3]);
      return ((n(a) - n(b)) * (life - per + 1) * 2) / (life * (life + 1));
    }
    case 'DDB':
    case 'DB':
    case 'VDB': {
      const cost = n(a);
      const salvage = n(b);
      const life = n(values[2]);
      const per = Math.trunc(n(values[3]));
      const factor = name === 'DDB' ? n(values[4] ?? 2) : 1;
      const rate = name === 'DB' ? 1 - (salvage / cost) ** (1 / life) : factor / life;
      let book = cost;
      let dep = 0;
      let totalVdb = 0;
      const from = name === 'VDB' ? Math.trunc(n(values[3])) + 1 : 1;
      const to = name === 'VDB' ? Math.trunc(n(values[4])) : per;
      for (let i = 1; i <= to; i++) {
        dep = Math.min(book * rate, book - salvage);
        if (name === 'VDB' && i >= from) totalVdb += dep;
        book -= dep;
      }
      return name === 'VDB' ? totalVdb : dep;
    }
    // Engineering
    case 'BIN2DEC':
    case 'OCT2DEC':
    case 'HEX2DEC': {
      const radix = name.startsWith('BIN') ? 2 : name.startsWith('OCT') ? 8 : 16;
      const v = parseInt(text(a), radix);
      if (Number.isNaN(v)) throw new FormulaError('#NUM!');
      return v;
    }
    case 'DEC2BIN':
    case 'DEC2OCT':
    case 'DEC2HEX': {
      const radix = name.endsWith('BIN') ? 2 : name.endsWith('OCT') ? 8 : 16;
      return Math.trunc(n(a))
        .toString(radix)
        .toUpperCase()
        .padStart(Math.trunc(n(b ?? 0)), '0');
    }
    case 'BIN2OCT':
    case 'BIN2HEX':
    case 'OCT2BIN':
    case 'OCT2HEX':
    case 'HEX2BIN':
    case 'HEX2OCT': {
      const from = name.startsWith('BIN') ? 2 : name.startsWith('OCT') ? 8 : 16;
      const to = name.endsWith('BIN') ? 2 : name.endsWith('OCT') ? 8 : 16;
      const v = parseInt(text(a), from);
      if (Number.isNaN(v)) throw new FormulaError('#NUM!');
      return v
        .toString(to)
        .toUpperCase()
        .padStart(Math.trunc(n(b ?? 0)), '0');
    }
    case 'BITAND':
      return Math.trunc(n(a)) & Math.trunc(n(b));
    case 'BITOR':
      return Math.trunc(n(a)) | Math.trunc(n(b));
    case 'BITXOR':
      return Math.trunc(n(a)) ^ Math.trunc(n(b));
    case 'BITLSHIFT':
      return Math.trunc(n(a)) << Math.trunc(n(b));
    case 'BITRSHIFT':
      return Math.trunc(n(a)) >> Math.trunc(n(b));
    case 'COMPLEX':
      return fmtCx({ re: n(a), im: n(b) });
    case 'IMREAL':
      return parseCx(a).re;
    case 'IMAGINARY':
      return parseCx(a).im;
    case 'IMABS': {
      const c = parseCx(a);
      return Math.hypot(c.re, c.im);
    }
    case 'IMARGUMENT': {
      const c = parseCx(a);
      return Math.atan2(c.im, c.re);
    }
    case 'IMCONJUGATE': {
      const c = parseCx(a);
      return fmtCx({ re: c.re, im: -c.im });
    }
    case 'IMSUM':
    case 'IMPRODUCT':
    case 'IMSUB':
    case 'IMDIV': {
      const cs = values.map(parseCx);
      let acc = cs[0] ?? { re: 0, im: 0 };
      for (const c of cs.slice(1)) {
        if (name === 'IMSUM') acc = { re: acc.re + c.re, im: acc.im + c.im };
        else if (name === 'IMSUB') acc = { re: acc.re - c.re, im: acc.im - c.im };
        else if (name === 'IMPRODUCT')
          acc = { re: acc.re * c.re - acc.im * c.im, im: acc.re * c.im + acc.im * c.re };
        else {
          const d = c.re ** 2 + c.im ** 2;
          if (!d) div0();
          acc = {
            re: (acc.re * c.re + acc.im * c.im) / d,
            im: (acc.im * c.re - acc.re * c.im) / d,
          };
        }
      }
      return fmtCx(acc);
    }
    case 'IMEXP':
    case 'IMLN':
    case 'IMSQRT':
    case 'IMSIN':
    case 'IMCOS':
    case 'IMTAN': {
      const c = parseCx(a);
      if (name === 'IMEXP')
        return fmtCx({ re: Math.exp(c.re) * Math.cos(c.im), im: Math.exp(c.re) * Math.sin(c.im) });
      if (name === 'IMLN')
        return fmtCx({ re: Math.log(Math.hypot(c.re, c.im)), im: Math.atan2(c.im, c.re) });
      if (name === 'IMSQRT') {
        const r = Math.sqrt(Math.hypot(c.re, c.im));
        const t = Math.atan2(c.im, c.re) / 2;
        return fmtCx({ re: r * Math.cos(t), im: r * Math.sin(t) });
      }
      if (name === 'IMSIN')
        return fmtCx({
          re: Math.sin(c.re) * Math.cosh(c.im),
          im: Math.cos(c.re) * Math.sinh(c.im),
        });
      if (name === 'IMCOS')
        return fmtCx({
          re: Math.cos(c.re) * Math.cosh(c.im),
          im: -Math.sin(c.re) * Math.sinh(c.im),
        });
      const s = { re: Math.sin(c.re) * Math.cosh(c.im), im: Math.cos(c.re) * Math.sinh(c.im) };
      const co = { re: Math.cos(c.re) * Math.cosh(c.im), im: -Math.sin(c.re) * Math.sinh(c.im) };
      const d = co.re ** 2 + co.im ** 2;
      return fmtCx({
        re: (s.re * co.re + s.im * co.im) / d,
        im: (s.im * co.re - s.re * co.im) / d,
      });
    }
    case 'IMPOWER': {
      const c = parseCx(a);
      const p = n(b);
      const r = Math.hypot(c.re, c.im) ** p;
      const t = Math.atan2(c.im, c.re) * p;
      return fmtCx({ re: r * Math.cos(t), im: r * Math.sin(t) });
    }
    case 'CONVERT': {
      const from = CONVERT[text(b)];
      const to = CONVERT[text(scalars[2] ?? values[2])];
      if (!from || !to || from[0] !== to[0]) {
        if (text(b) === 'C' && text(scalars[2] ?? values[2]) === 'F') return (n(a) * 9) / 5 + 32;
        if (text(b) === 'F' && text(scalars[2] ?? values[2]) === 'C') return ((n(a) - 32) * 5) / 9;
        if (text(b) === 'C' && text(scalars[2] ?? values[2]) === 'K') return n(a) + 273.15;
        if (text(b) === 'K' && text(scalars[2] ?? values[2]) === 'C') return n(a) - 273.15;
        throw new FormulaError('#N/A');
      }
      return (n(a) * from[1]) / to[1];
    }
    case 'DELTA':
      return n(a) === n(b ?? 0) ? 1 : 0;
    case 'GESTEP':
      return n(a) >= n(b ?? 0) ? 1 : 0;
    case 'ERF':
    case 'ERF.PRECISE':
      return erf(n(a));
    case 'ERFC':
    case 'ERFC.PRECISE':
      return 1 - erf(n(a));
    // Information
    case 'ISEVEN':
      return Math.trunc(n(a)) % 2 === 0;
    case 'ISODD':
      return Math.abs(Math.trunc(n(a))) % 2 === 1;
    case 'TYPE':
      return typeof a === 'number' ? 1 : typeof a === 'string' ? 2 : typeof a === 'boolean' ? 4 : 1;
    case 'ISNONTEXT':
      return typeof a !== 'string';
    case 'ENCODEURL':
      return encodeURIComponent(text(a));
    // Database
    case 'DSUM':
    case 'DAVERAGE':
    case 'DCOUNT':
    case 'DCOUNTA':
    case 'DMAX':
    case 'DMIN':
    case 'DPRODUCT':
    case 'DSTDEV':
    case 'DSTDEVP':
    case 'DVAR':
    case 'DVARP':
    case 'DGET': {
      const db = grids[0] ?? [];
      const crit = grids[2] ?? [];
      const headers = (db[0] ?? []).map((h) => text(h).toLowerCase());
      const fieldIdx =
        typeof b === 'number' ? Math.trunc(b) - 1 : headers.indexOf(text(b).toLowerCase());
      if (fieldIdx < 0) throw new FormulaError('#VALUE!');
      const critHeads = (crit[0] ?? []).map((h) => headers.indexOf(text(h).toLowerCase()));
      const rows = db
        .slice(1)
        .filter((row) =>
          crit
            .slice(1)
            .some((critRow) =>
              critRow.every(
                (c, j) => c === null || c === '' || matchesCriteria(row[critHeads[j]] ?? null, c),
              ),
            ),
        );
      const vals = rows.map((r) => r[fieldIdx] ?? null);
      const ns = nums(vals);
      switch (name) {
        case 'DSUM':
          return ns.reduce((s, x) => s + x, 0);
        case 'DAVERAGE':
          return mean(ns);
        case 'DCOUNT':
          return ns.length;
        case 'DCOUNTA':
          return vals.filter((v) => v !== null && v !== '').length;
        case 'DMAX':
          return ns.length ? Math.max(...ns) : 0;
        case 'DMIN':
          return ns.length ? Math.min(...ns) : 0;
        case 'DPRODUCT':
          return ns.reduce((p, x) => p * x, 1);
        case 'DGET':
          if (vals.length !== 1) throw new FormulaError(vals.length ? '#NUM!' : '#VALUE!');
          return vals[0];
        default: {
          const m = mean(ns);
          const sample = name === 'DSTDEV' || name === 'DVAR';
          const v = ns.reduce((s, x) => s + (x - m) ** 2, 0) / (ns.length - (sample ? 1 : 0));
          return name.startsWith('DSTDEV') ? Math.sqrt(v) : v;
        }
      }
    }
    default:
      return undefined;
  }
}

import { confidenceHalfWidth } from './confidence-half-width';
import { dateToExcelSerial } from './date-to-excel-serial';
import { div0 } from './div0';
import { etsStat } from './ets-stat';
import { excelSerialToDate } from './excel-serial-to-date';
import { fact } from './fact';
import { forecastAt } from './forecast-at';
import { gcd2 } from './gcd2';
import { mean } from './mean';
import { n } from './n';
import { nums } from './nums';
import { percentile } from './percentile';
import { resolveFit } from './resolve-fit';
import { FormulaError } from './sheet-formula-parser';
import type { ExtendedFunctionArgs, FnValue } from './sheet-functions-shared';
import { text } from './text';

/** Math/trig, statistical, text, date/time and lookup functions. */
export function evaluateGeneralFunction(args: ExtendedFunctionArgs): FnValue | undefined {
  const { name, values, grids, scalars, xs, a, b } = args;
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
            ? (g1[i] ?? 0) ** 2 - (g2[i] ?? 0) ** 2
            : name === 'SUMX2PY2'
              ? (g1[i] ?? 0) ** 2 + (g2[i] ?? 0) ** 2
              : ((g1[i] ?? 0) - (g2[i] ?? 0)) ** 2;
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
          ? (m[0]![0] ?? 0)
          : m[0]!.reduce(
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
      if (g.length === 1) return 1 / (g[0]![0] ?? 0);
      if (g.length === 2) {
        const d = (g[0]![0] ?? 0) * (g[1]![1] ?? 0) - (g[0]![1] ?? 0) * (g[1]![0] ?? 0);
        if (d === 0) throw new FormulaError('#NUM!');
        return (g[1]![1] ?? 0) / d;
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
        const v = vals[s[i] ?? ''];
        if (!v) throw new FormulaError('#VALUE!');
        total += v < (vals[s[i + 1] ?? ''] ?? 0) ? -v : v;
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
        sxy += ((xsv[i] ?? 0) - mx) * ((ys[i] ?? 0) - my);
        sxx += ((xsv[i] ?? 0) - mx) ** 2;
        syy += ((ys[i] ?? 0) - my) ** 2;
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
    default:
      return undefined;
  }
}

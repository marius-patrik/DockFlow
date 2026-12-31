import { div0 } from './div0';
import { erf } from './erf';
import { fmtCx } from './fmt-cx';
import { matchesCriteria } from './matches-criteria';
import { mean } from './mean';
import { n } from './n';
import { nums } from './nums';
import { parseCx } from './parse-cx';
import { FormulaError } from './sheet-formula-parser';
import { CONVERT, type ExtendedFunctionArgs, type FnValue } from './sheet-functions-shared';
import { text } from './text';

/** Financial, engineering, information and database functions. */
export function evaluateFinancialFunction(args: ExtendedFunctionArgs): FnValue | undefined {
  const { name, values, grids, scalars, a, b } = args;
  switch (name) {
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
                (c, j) =>
                  c === null || c === '' || matchesCriteria(row[critHeads[j] ?? -1] ?? null, c),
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

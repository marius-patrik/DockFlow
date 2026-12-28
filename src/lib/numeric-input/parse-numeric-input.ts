/**
 * Parse a typed numeric setting (UX phase 32). Accepts grouping
 * spaces, decimal comma or dot (the last separator wins when both
 * appear), a leading sign, k/M magnitude suffixes and a trailing
 * unit. Convertible units (time, data, length) convert into the field's
 * unit; anything unrecognised returns null, never a guess.
 */

const TIME_IN_MS: Record<string, number> = {
  ms: 1,
  s: 1000,
  sec: 1000,
  secs: 1000,
  second: 1000,
  seconds: 1000,
  min: 60_000,
  mins: 60_000,
  minute: 60_000,
  minutes: 60_000,
  h: 3_600_000,
  hr: 3_600_000,
  hour: 3_600_000,
  hours: 3_600_000,
};

const LENGTH_IN_MM: Record<string, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  inch: 25.4,
  inches: 25.4,
  ft: 304.8,
};

const DATA_IN_MB: Record<string, number> = {
  kb: 0.001,
  mb: 1,
  gb: 1000,
  tb: 1_000_000,
};

function unitFactor(typed: string, fieldUnit: string): number | null {
  const from = typed.toLowerCase();
  const to = fieldUnit.toLowerCase();
  if (from === to) return 1;
  if (from in TIME_IN_MS && to in TIME_IN_MS) {
    return (TIME_IN_MS[from] as number) / (TIME_IN_MS[to] as number);
  }
  if (from in DATA_IN_MB && to in DATA_IN_MB) {
    return (DATA_IN_MB[from] as number) / (DATA_IN_MB[to] as number);
  }
  if (from in LENGTH_IN_MM && to in LENGTH_IN_MM) {
    return (LENGTH_IN_MM[from] as number) / (LENGTH_IN_MM[to] as number);
  }
  return null;
}

export function parseNumericInput(text: string, unit?: string): number | null {
  let rest = text.trim().replace(/[\s  ]/g, '');
  if (!rest) return null;

  let factor = 1;
  const unitMatch = rest.match(/([a-zA-Z%×]+)$/);
  if (unitMatch) {
    const suffix = unitMatch[1] as string;
    rest = rest.slice(0, -suffix.length);
    if (suffix === 'k' || suffix === 'K') {
      factor = 1000;
    } else if (suffix === 'M') {
      factor = 1_000_000;
    } else if (unit) {
      const converted = unitFactor(suffix, unit);
      if (converted === null) return null;
      factor = converted;
    } else {
      return null;
    }
  }
  if (!rest) return null;

  const lastComma = rest.lastIndexOf(',');
  const lastDot = rest.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    const decimal = lastComma > lastDot ? ',' : '.';
    const grouping = decimal === ',' ? '.' : ',';
    rest = rest.split(grouping).join('').replace(decimal, '.');
  } else if (lastComma >= 0) {
    rest = rest.replace(',', '.');
    if (rest.includes(',')) return null;
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(rest)) return null;
  const value = Number(rest) * factor;
  return Number.isFinite(value) ? value : null;
}

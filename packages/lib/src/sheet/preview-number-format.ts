import { patternFor } from '@dockflow/lib/sheet/sheet-format-pattern-for';

/** Excel serial to Date (1900 system, fictitious 1900-02-29 = serial 60). */
function serialToDate(serial: number): Date {
  const days = serial >= 60 ? serial - 1 : serial;
  return new Date(Date.UTC(1899, 11, 31) + days * 86_400_000);
}

function formatFraction(value: number, maxDenominator: number): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const whole = Math.floor(abs);
  let bestNum = 0;
  let bestDen = 1;
  let bestError = Number.POSITIVE_INFINITY;
  for (let den = 1; den <= maxDenominator; den++) {
    const num = Math.round((abs - whole) * den);
    const error = Math.abs(abs - whole - num / den);
    if (error < bestError) {
      bestError = error;
      bestNum = num;
      bestDen = den;
    }
  }
  if (bestNum === 0) return `${sign}${whole}`;
  if (bestNum === bestDen) return `${sign}${whole + 1}`;
  return whole ? `${sign}${whole} ${bestNum}/${bestDen}` : `${sign}${bestNum}/${bestDen}`;
}

function groupThousands(text: string): string {
  const [int, ...rest] = text.split('.');
  const grouped = (int as string).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return rest.length ? `${grouped}.${rest.join('.')}` : grouped;
}

/**
 * Sample preview for a number-format pattern: the catalogue patterns
 * plus custom patterns built from the same tokens. Negative section
 * after ';' honoured ([Red] noted by prefix in preview text only via
 * parentheses/minus shape; colour itself is a rendering concern).
 */
export function previewNumberFormat(value: number | string, pattern: string): string {
  const resolved = patternFor(pattern);
  if (typeof value === 'string') return value;
  if (!Number.isFinite(value)) return String(value);
  const sections = resolved.split(';');
  let section = sections[0] as string;
  let magnitude = value;
  if (value < 0 && sections.length > 1) {
    section = sections[1] as string;
    magnitude = Math.abs(value);
  }
  const clean = section.replace(/\[Red\]/gi, '').trim();
  if (clean === 'General' || clean === '@') {
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 1e10) / 1e10);
  }
  if (/^0+$/.test(clean)) return String(Math.round(magnitude)).padStart(clean.length, '0');
  if (clean.includes('[h]')) {
    const totalSeconds = Math.round(magnitude * 86_400);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  if (/(yyyy|mmmm|dddd)/.test(clean) || /^h:mm/.test(clean)) {
    const date = serialToDate(magnitude);
    const months = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const pad = (n: number) => String(n).padStart(2, '0');
    if (clean.startsWith('dddd')) {
      return `${days[date.getUTCDay()]}, ${months[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
    }
    if (clean.includes('yyyy')) {
      return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
    }
    const ampm = clean.includes('AM/PM');
    let hours = date.getUTCHours();
    const suffix = ampm ? (hours >= 12 ? ' PM' : ' AM') : '';
    if (ampm) hours = hours % 12 || 12;
    return `${hours}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}${suffix}`;
  }
  if (clean.includes('?/')) {
    const digits = (clean.split('/')[1] ?? '').replace(/[^?]/g, '').length || 1;
    const text = formatFraction(magnitude, 10 ** digits - 1);
    return value < 0 && sections.length === 1 ? `-${text}` : text;
  }
  if (/E\+00/i.test(clean)) {
    const decimals = (/0\.(0+)E/i.exec(clean)?.[1] ?? '').length;
    const text = magnitude.toExponential(decimals).replace('e', 'E');
    return value < 0 && sections.length === 1 ? `-${text}` : text;
  }
  const percent = clean.includes('%');
  const decimals = (/0\.(0+)/.exec(clean)?.[1] ?? '').length;
  const scaled = percent ? magnitude * 100 : magnitude;
  let number = scaled.toFixed(decimals);
  if (clean.includes(',')) number = groupThousands(number);
  const currency = /"([^"]*)"/.exec(clean)?.[1] ?? (clean.includes('€') ? '€' : '');
  const accounting = clean.startsWith('_(');
  let text: string;
  if (accounting) {
    const symbol = currency || '$';
    text =
      magnitude === 0 ? `${symbol} -` : value < 0 ? `${symbol} (${number})` : `${symbol} ${number}`;
    return text;
  }
  if (currency === '$') text = `$${number}`;
  else if (currency) text = `${number} ${currency}`;
  else text = number;
  if (percent) text = `${number}%`;
  if (value < 0) {
    if (sections.length > 1) return clean.includes('(') ? `(${text})` : `-${text}`;
    return `-${text}`;
  }
  return text;
}

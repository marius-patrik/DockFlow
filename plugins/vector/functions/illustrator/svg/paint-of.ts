import { type Paint, solidPaint } from '../model';

export function paintOf(value: string | undefined, defs: Map<string, Paint>): Paint | null {
  if (value === undefined) return null;
  if (value === 'none') return { type: 'none' };
  const ref = value.match(/url\(#([^)]+)\)/);
  if (ref) return defs.get(ref[1] ?? '') ?? { type: 'none' };
  return solidPaint(value);
}

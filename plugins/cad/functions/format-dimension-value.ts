import { type DimensionFormatOptions, type DimensionKind, UNIT_DIVISOR } from './sketch-dimensions';

export function formatDimensionValue(
  valueMm: number,
  options: DimensionFormatOptions & { kind?: DimensionKind; driven?: boolean } = {},
): string {
  const precision = Math.min(6, Math.max(0, Math.round(options.precision ?? 2)));
  const unit = options.unit ?? 'mm';
  const scaled = options.kind === 'angle' ? valueMm : valueMm / UNIT_DIVISOR[unit];
  let text = scaled.toFixed(precision);
  if (!options.trailingZeros && text.includes('.')) {
    text = text.replace(/0+$/, '').replace(/\.$/, '');
  }
  if (text === '-0') text = '0';
  const prefix = options.kind === 'diameter' ? '⌀' : options.kind === 'radius' ? 'R' : '';
  const suffix =
    options.kind === 'angle' ? '°' : (options.showUnit ?? unit !== 'mm') ? ` ${unit}` : '';
  const body = `${prefix}${text}${suffix}`;
  return options.driven ? `(${body})` : body;
}

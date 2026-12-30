import { round, type StrokeStyle } from '../model';

export function strokeAttrs(style: StrokeStyle): string {
  const cap = style.cap === 'projecting' ? 'square' : style.cap;
  return [
    `stroke-width="${round(style.weight)}"`,
    `stroke-linecap="${cap}"`,
    `stroke-linejoin="${style.join}"`,
    `stroke-miterlimit="${round(style.miterLimit)}"`,
    style.dash.length ? `stroke-dasharray="${style.dash.map(round).join(' ')}"` : '',
    style.dashOffset ? `stroke-dashoffset="${round(style.dashOffset)}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

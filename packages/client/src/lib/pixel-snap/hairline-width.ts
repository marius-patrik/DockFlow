/**
 * Width of a one-device-pixel hairline in CSS pixels: exactly 1px on
 * an unscaled display, 0.8px at 125% scaling, 2/3px at 150%, 0.5px
 * on retina — always one physical pixel, never a blurred seam
 * (UX §6 pixel-snapping, TODO row 41).
 */
export function hairlineWidth(devicePixelRatio: number): number {
  const ratio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return 1 / ratio;
}

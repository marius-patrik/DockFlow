/**
 * Snap a CSS length to the nearest whole device pixel at the given
 * device-pixel ratio, so hairlines and 1px seams land on physical
 * pixels instead of blurring across two at 125%/150% scaling
 * (UX §6 pixel-snapping, TODO row 41). A non-positive or non-finite
 * ratio falls back to 1 (unscaled display).
 */
export function snapToDevicePixel(value: number, devicePixelRatio: number): number {
  const ratio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.round(value * ratio) / ratio;
}

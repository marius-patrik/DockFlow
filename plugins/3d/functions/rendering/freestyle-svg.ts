import type { BlenderRenderSettings } from '../scene-types';

/** Freestyle SVG from line sets/styles + supplied 2D segments. */
export function freestyleSvg(
  settings: BlenderRenderSettings,
  segments: [number, number, number, number][],
  width = 640,
  height = 360,
): string {
  const style = settings.freestyle.lineStyles[0];
  const color = style
    ? `rgb(${style.color.map((c) => Math.round(c * 255)).join(',')})`
    : 'rgb(0,0,0)';
  const paths = segments
    .slice(0, 10000)
    .map(([x1, y1, x2, y2]) => `<path d="M ${x1} ${y1} L ${x2} ${y2}"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g fill="none" stroke="${color}" stroke-opacity="${style?.alpha ?? 1}" stroke-width="${style?.thickness ?? 1}">${paths}</g></svg>`;
}

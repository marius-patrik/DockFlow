import type { SlideShape, SlideTheme } from '@dockflow/plugin-slide/functions/slide-model';
import { sameColour } from './slide-clipboard-same-colour';

/** Remap exact source-theme colours/fonts onto the destination theme
 * (Paste Special → Use Destination Theme). */
export function remapShapeToTheme(
  shape: SlideShape,
  source: SlideTheme,
  destination: SlideTheme,
): SlideShape {
  const colour = (value: string) =>
    sameColour(value, source.text)
      ? destination.text
      : sameColour(value, source.accent)
        ? destination.accent
        : sameColour(value, source.background)
          ? destination.background
          : value;
  return {
    ...shape,
    color: colour(shape.color),
    fill: colour(shape.fill),
    lineColor: colour(shape.lineColor),
    fontFamily:
      shape.fontFamily === source.headingFont
        ? destination.headingFont
        : shape.fontFamily === source.bodyFont
          ? destination.bodyFont
          : shape.fontFamily,
    chart: shape.chart
      ? {
          ...shape.chart,
          series: shape.chart.series.map((s) => ({ ...s, color: colour(s.color) })),
        }
      : shape.chart,
  };
}

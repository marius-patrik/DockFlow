import type { Paint, Swatch } from '../../../functions/illustrator/model';
import { paintBaseColor } from '../../../functions/illustrator/paint-base-color';

export function PaintPreview({ paint, swatches }: { paint: Paint; swatches: Swatch[] }) {
  let background = 'transparent';
  if (paint.type === 'solid') background = paintBaseColor(paint, swatches) ?? 'transparent';
  else if (paint.type === 'gradient') {
    const stops = paint.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(', ');
    background =
      paint.gradientType === 'linear'
        ? `linear-gradient(${paint.angle + 90}deg, ${stops})`
        : paint.gradientType === 'radial'
          ? `radial-gradient(circle, ${stops})`
          : `linear-gradient(135deg, ${stops})`;
  } else if (paint.type === 'pattern') {
    background = `repeating-linear-gradient(45deg, ${paint.foreground} 0 4px, ${paint.background ?? 'transparent'} 4px 8px)`;
  }
  return (
    <span
      className="size-6 shrink-0 rounded border border-border"
      style={{
        background:
          paint.type === 'none'
            ? 'linear-gradient(to top right, transparent 46%, #e03131 46%, #e03131 54%, transparent 54%)'
            : background,
      }}
    />
  );
}

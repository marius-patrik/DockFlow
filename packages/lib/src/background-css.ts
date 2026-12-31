import { mixColors } from '@dockflow/lib/color/mix-colors';
import { ALIGN_POSITION } from '@dockflow/lib/slide/slide-design';
import type { SlideBackgroundFill } from '@dockflow/lib/slide/slide-model';
import { hexRgb } from '@dockflow/lib/slide-design-hex-rgb';

function withTransparency(hex: string, transparency: number): string {
  if (transparency <= 0) return hex;
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${(1 - transparency).toFixed(3)})`;
}

function patternImage(pattern: string, fg: string, bg: string): string {
  switch (pattern) {
    case 'dots':
      return `radial-gradient(circle, ${fg} 1.5px, ${bg} 1.6px)`;
    case 'grid':
      return `linear-gradient(${fg} 1px, transparent 1px), linear-gradient(90deg, ${fg} 1px, ${bg} 1px)`;
    case 'cross':
      return `repeating-linear-gradient(45deg, ${fg} 0 1px, ${bg} 1px 10px), repeating-linear-gradient(-45deg, ${fg} 0 1px, transparent 1px 10px)`;
    case 'horizontal':
      return `repeating-linear-gradient(0deg, ${fg} 0 1px, ${bg} 1px 8px)`;
    case 'vertical':
      return `repeating-linear-gradient(90deg, ${fg} 0 1px, ${bg} 1px 8px)`;
    case 'checker':
      return `repeating-conic-gradient(${fg} 0% 25%, ${bg} 0% 50%)`;
    default:
      return `repeating-linear-gradient(45deg, ${fg} 0 1px, ${bg} 1px 10px)`;
  }
}

/** CSS background for a fill (canvas, thumbnail, present share this). */
export function backgroundCss(fill: SlideBackgroundFill): Record<string, string> {
  const color = withTransparency(fill.color, fill.transparency);
  const offset = `${fill.offsetXPct}% ${fill.offsetYPct}%`;
  switch (fill.kind) {
    case 'gradient': {
      const stops = (
        fill.gradientStops.length
          ? fill.gradientStops
          : [
              { color: fill.color, position: 0 },
              { color: '#ffffff', position: 1 },
            ]
      )
        .map(
          (s) => `${withTransparency(s.color, fill.transparency)} ${Math.round(s.position * 100)}%`,
        )
        .join(', ');
      return {
        backgroundColor: color,
        backgroundImage:
          fill.gradientType === 'radial'
            ? `radial-gradient(circle, ${stops})`
            : `linear-gradient(${fill.gradientAngle}deg, ${stops})`,
      };
    }
    case 'picture':
      return fill.pictureDataUrl
        ? {
            backgroundColor: color,
            backgroundImage: `url("${fill.pictureDataUrl}")`,
            backgroundRepeat: fill.tile ? 'repeat' : 'no-repeat',
            backgroundSize: fill.tile ? `${fill.tileScalePct}%` : 'cover',
            backgroundPosition: fill.tile ? offset : ALIGN_POSITION[fill.alignment],
          }
        : { backgroundColor: color };
    case 'texture': {
      const fg = mixColors(fill.color, '#000000', 0.12);
      return {
        backgroundColor: color,
        backgroundImage: patternImage(
          fill.texture === 'paper' || fill.texture === 'canvas' ? 'dots' : fill.texture,
          fg,
          color,
        ),
        backgroundSize: `${Math.max(4, fill.tileScalePct / 8)}px ${Math.max(4, fill.tileScalePct / 8)}px`,
        backgroundPosition: offset,
      };
    }
    case 'pattern':
      return {
        backgroundColor: fill.patternBackground,
        backgroundImage: patternImage(fill.pattern, fill.patternForeground, fill.patternBackground),
        backgroundSize: `${Math.max(6, fill.tileScalePct / 6)}px ${Math.max(6, fill.tileScalePct / 6)}px`,
        backgroundPosition: offset,
      };
    default:
      return { backgroundColor: color };
  }
}

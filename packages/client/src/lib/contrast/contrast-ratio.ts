import type { Rgba } from '../color/rgba';

/** WCAG 2.2 relative luminance of an sRGB colour. */
function luminance({ r, g, b }: Rgba): number {
  const linear = (channel: number) => {
    const x = channel / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/**
 * WCAG contrast ratio between a foreground and background colour. A
 * translucent foreground is composited over the background first, as the
 * browser paints it. The background is taken at face value, so a tinted
 * (alpha) surface is judged against its full-strength colour.
 */
export function contrastRatio(foreground: Rgba, background: Rgba): number {
  const painted: Rgba =
    foreground.a >= 1
      ? foreground
      : {
          r: foreground.r * foreground.a + background.r * (1 - foreground.a),
          g: foreground.g * foreground.a + background.g * (1 - foreground.a),
          b: foreground.b * foreground.a + background.b * (1 - foreground.a),
          a: 1,
        };
  const paintedLuminance = luminance(painted);
  const backgroundLuminance = luminance(background);
  const hi = Math.max(paintedLuminance, backgroundLuminance);
  const lo = Math.min(paintedLuminance, backgroundLuminance);
  return (hi + 0.05) / (lo + 0.05);
}

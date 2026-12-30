import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { substituteFont } from './substitute-font';

/** CSS projection of the character format (canvas + dialog preview). */
export function characterCss(shape: SlideShape): Record<string, string | number | undefined> {
  const shadows: string[] = [];
  if (shape.textShadow) shadows.push('0.06em 0.06em 0.08em rgba(0,0,0,0.45)');
  if (shape.textGlow) shadows.push(`0 0 0.35em ${shape.color}`);
  const numeric = [
    shape.numberForm === 'lining'
      ? 'lining-nums'
      : shape.numberForm === 'oldstyle'
        ? 'oldstyle-nums'
        : '',
    shape.numberSpacing === 'tabular'
      ? 'tabular-nums'
      : shape.numberSpacing === 'proportional'
        ? 'proportional-nums'
        : '',
  ].filter(Boolean);
  return {
    fontFamily: `'${substituteFont(shape.fontFamily)}', sans-serif`,
    fontWeight: shape.bold ? 700 : 400,
    fontStyle: shape.italic ? 'italic' : undefined,
    color: shape.color,
    backgroundColor: shape.highlight !== 'transparent' ? shape.highlight : undefined,
    textDecoration:
      [shape.underline ? 'underline' : '', shape.strike ? 'line-through' : '']
        .filter(Boolean)
        .join(' ') || undefined,
    letterSpacing: shape.charSpacingPt ? `${shape.charSpacingPt}pt` : undefined,
    textTransform: shape.caps === 'all' ? 'uppercase' : undefined,
    fontVariantCaps: shape.caps === 'small' ? 'small-caps' : undefined,
    fontKerning: shape.kerning ? 'normal' : 'none',
    fontVariantLigatures:
      shape.ligatures === 'none'
        ? 'none'
        : shape.ligatures === 'discretionary'
          ? 'discretionary-ligatures'
          : shape.ligatures === 'historical'
            ? 'historical-ligatures'
            : 'common-ligatures',
    fontVariantNumeric: numeric.length ? numeric.join(' ') : undefined,
    fontFeatureSettings: shape.stylisticSet
      ? `"ss${String(shape.stylisticSet).padStart(2, '0')}"`
      : undefined,
    textShadow: shadows.length ? shadows.join(', ') : undefined,
    WebkitTextStroke: shape.textOutline ? `0.03em ${shape.color}` : undefined,
    transform:
      [
        shape.baseline === 'super'
          ? 'translateY(-0.35em) scale(0.7)'
          : shape.baseline === 'sub'
            ? 'translateY(0.2em) scale(0.7)'
            : '',
        shape.baselineOffsetPct ? `translateY(${-shape.baselineOffsetPct / 100}em)` : '',
        shape.equalizeHeight ? 'scaleY(1.15)' : '',
        shape.textRotation3d ? `perspective(400px) rotateY(${shape.textRotation3d}deg)` : '',
      ]
        .filter(Boolean)
        .join(' ') || undefined,
    WebkitBoxReflect: shape.textReflection
      ? 'below 0.1em linear-gradient(transparent 65%, rgba(255,255,255,0.35))'
      : undefined,
  };
}

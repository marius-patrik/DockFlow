import type { SlideShape, SlideTheme } from '@dockflow/plugin-slide/functions/slide-model';

function shade(hex: string, factor: number): string {
  const match = hex.match(/^#([0-9a-f]{6})$/i);
  if (!match) return hex;
  const value = Number.parseInt(match[1] ?? '', 16);
  const channel = (shift: number) =>
    Math.max(0, Math.min(255, Math.round(((value >> shift) & 0xff) * factor)));
  return `#${[channel(16), channel(8), channel(0)]
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** The shape patch a Quick Style applies, derived from the deck theme. */
export function quickStylePatch(styleId: string, theme: SlideTheme): Partial<SlideShape> {
  const base: Partial<SlideShape> = {
    quickStyle: styleId,
    effectPreset: '',
    shapeShadow: false,
    shapeReflection: false,
    shapeGlow: false,
    shapeSoftEdges: false,
    shapeBevel: false,
    shapeRotation3d: 0,
    shapeRotation3dY: 0,
    fillType: 'solid',
  };
  switch (styleId) {
    case 'accent-outline':
      return {
        ...base,
        fill: 'transparent',
        fillType: 'none',
        lineColor: theme.accent,
        lineWidth: 2.25,
        color: theme.text,
      };
    case 'accent-light':
      return {
        ...base,
        fill: shade(theme.accent, 2.6),
        lineColor: theme.accent,
        lineWidth: 1.5,
        color: theme.text,
      };
    case 'dark-filled':
      return {
        ...base,
        fill: shade(theme.accent, 0.45),
        lineColor: 'transparent',
        color: '#ffffff',
      };
    case 'gradient':
      return {
        ...base,
        fillType: 'gradient',
        gradientFrom: shade(theme.accent, 1.35),
        gradientTo: shade(theme.accent, 0.6),
        gradientAngle: 90,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
      };
    case 'gradient-dark':
      return {
        ...base,
        fillType: 'gradient',
        gradientFrom: shade(theme.accent, 0.8),
        gradientTo: shade(theme.accent, 0.25),
        gradientAngle: 45,
        fill: shade(theme.accent, 0.5),
        lineColor: 'transparent',
        color: '#ffffff',
      };
    case 'shadow':
      return {
        ...base,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
        shapeShadow: true,
        effectPreset: 'shadow',
      };
    case 'glow':
      return {
        ...base,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
        shapeGlow: true,
        effectPreset: 'glow',
      };
    case 'bevel':
      return {
        ...base,
        fill: theme.accent,
        lineColor: shade(theme.accent, 0.6),
        lineWidth: 1,
        color: '#ffffff',
        shapeBevel: true,
        effectPreset: 'bevel',
      };
    case 'reflection':
      return {
        ...base,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
        shapeReflection: true,
        effectPreset: 'reflection',
      };
    case 'soft':
      return {
        ...base,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
        shapeSoftEdges: true,
        effectPreset: 'soft-edges',
      };
    case 'intense':
      return {
        ...base,
        fillType: 'gradient',
        gradientFrom: shade(theme.accent, 1.2),
        gradientTo: shade(theme.accent, 0.5),
        fill: theme.accent,
        lineColor: shade(theme.accent, 0.5),
        lineWidth: 1.5,
        color: '#ffffff',
        shapeShadow: true,
        shapeBevel: true,
        effectPreset: 'intense',
      };
    default:
      return { ...base, fill: theme.accent, lineColor: 'transparent', color: '#ffffff' };
  }
}

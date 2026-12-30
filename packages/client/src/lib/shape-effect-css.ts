import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** CSS filter / shadow / transform extras for shape effects. */
export function shapeEffectCss(shape: SlideShape): Record<string, string> {
  const filters: string[] = [];
  if (shape.shapeShadow) filters.push('drop-shadow(4px 5px 4px rgba(0,0,0,0.45))');
  if (shape.shapeGlow)
    filters.push(
      `drop-shadow(0 0 10px ${shape.fill === 'transparent' ? shape.color : shape.fill})`,
    );
  if (shape.shapeSoftEdges) filters.push('blur(1.2px)');
  const css: Record<string, string> = {};
  if (filters.length) css.filter = filters.join(' ');
  if (shape.shapeBevel)
    css.boxShadow = 'inset 2px 2px 4px rgba(255,255,255,0.55), inset -3px -3px 5px rgba(0,0,0,0.4)';
  if (shape.shapeReflection)
    css.WebkitBoxReflect = 'below 2px linear-gradient(transparent 62%, rgba(255,255,255,0.35))';
  return css;
}

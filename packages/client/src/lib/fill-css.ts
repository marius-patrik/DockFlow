import { TEXTURE_PATTERNS } from '@dockflow/plugin-slide/functions/slide-drawing';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

/** CSS background for a shape fill (solid / gradient / picture / texture). */
export function fillCss(shape: SlideShape): { background: string; backgroundSize?: string } {
  switch (shape.fillType) {
    case 'none':
      return { background: 'transparent' };
    case 'gradient':
      return {
        background: `linear-gradient(${shape.gradientAngle}deg, ${shape.gradientFrom}, ${shape.gradientTo})`,
      };
    case 'picture':
      return shape.fillImageDataUrl
        ? { background: `center / cover no-repeat url("${shape.fillImageDataUrl}")` }
        : { background: shape.fill };
    case 'texture': {
      const pattern = TEXTURE_PATTERNS[shape.texture];
      return pattern
        ? { background: `${pattern}, ${shape.fill}`, backgroundSize: '14px 14px, auto' }
        : { background: shape.fill };
    }
    default:
      return { background: shape.fill };
  }
}

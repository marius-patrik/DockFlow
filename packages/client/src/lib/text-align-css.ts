import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function textAlignCss(shape: SlideShape): Record<string, string | undefined> {
  return {
    textAlign: shape.align === 'distributed' ? 'justify' : shape.align,
    textAlignLast: shape.align === 'distributed' ? 'justify' : undefined,
  };
}

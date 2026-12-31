import { DIAGRAM_PALETTE_GLYPH_STROKE_WIDTH } from '@dockflow/lib/svg-preview-stroke-widths';
import type { ShapeKind } from '@dockflow/plugin-diagram/functions/diagram-model';
import { ShapeSvg } from './ShapeSvg';

export function PaletteGlyph({ shape }: { shape: ShapeKind }) {
  return (
    <span className="relative mx-auto block h-5 w-8 shrink-0">
      <ShapeSvg
        shape={shape}
        fill="transparent"
        stroke="currentColor"
        strokeWidth={DIAGRAM_PALETTE_GLYPH_STROKE_WIDTH}
      />
    </span>
  );
}

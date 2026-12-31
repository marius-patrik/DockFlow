import type { DocumentDrawing } from '@dockflow/lib/document/draw';

/** Floating-object box style: size, align, rotation, wrap float. */
export function drawingBoxStyle(drawing: DocumentDrawing): string {
  const margin =
    drawing.align === 'left'
      ? 'margin:0.2cm auto 0.2cm 0'
      : drawing.align === 'right'
        ? 'margin:0.2cm 0 0.2cm auto'
        : 'margin:0.2cm auto';
  const float =
    drawing.wrap === 'square' || drawing.wrap === 'tight'
      ? `float:${drawing.align === 'right' ? 'right' : 'left'};margin:0.2cm;`
      : '';
  const rotate = drawing.rotation ? `transform:rotate(${drawing.rotation}deg);` : '';
  return `width:${drawing.widthCm}cm;height:${drawing.heightCm}cm;${margin};${float}${rotate}`;
}

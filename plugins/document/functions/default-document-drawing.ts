import type { DocumentDrawing } from './draw';

export function defaultDocumentDrawing(): DocumentDrawing {
  return {
    widthCm: 15,
    heightCm: 8,
    strokes: [],
    wrap: 'inline',
    align: 'centre',
    rotation: 0,
    background: '#ffffff',
    altText: '',
    annotation: false,
  };
}

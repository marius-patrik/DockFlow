import type { AltTextKind } from './accessibility-model';

export function kindLabel(kind: AltTextKind): string {
  const labels: Record<AltTextKind, string> = {
    picture: 'Picture',
    shape: 'Shape',
    textbox: 'Text box',
    chart: 'Chart',
    smartart: 'SmartArt',
    drawing: 'Ink drawing',
    table: 'Table',
    equation: 'Equation',
    video: 'Video',
    audio: 'Audio',
    model3d: '3D model',
  };
  return labels[kind];
}

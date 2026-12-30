import type { MaskShape } from '@/lib/illustrator/evaluate';
import type { BlendMode, Vec } from '@/lib/illustrator/model';

export interface Vertex {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface VertexBatch {
  blendMode: BlendMode;
  vertices: Vertex[];
  clipPolygons?: Vec[][] | undefined;
  maskShapes?: MaskShape[] | undefined;
  maskInvert?: boolean | undefined;
  maskClip?: boolean | undefined;
}

export interface ViewTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

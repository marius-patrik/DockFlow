import type { CadDesign, CadDrawing, CadRecomputeResult } from '../../cad-types';
import type { DrawingEdge, Triangle, Vec2, Vec3, ViewBasis } from './drawing-types';

export interface ViewTransform {
  basis: ViewBasis;
  centre: Vec2;
  position: Vec2;
  scale: number;
  toSheet: (xy: Vec2) => Vec2;
  projectToSheet: (point: Vec3) => Vec2;
}

export const EDGE_LAYERS: Record<
  DrawingEdge['cls'],
  { layer: string; dash?: string; widthMm?: number }
> = {
  visible: { layer: 'VISIBLE', widthMm: 0.5 },
  hidden: { layer: 'HIDDEN', dash: '4 2', widthMm: 0.25 },
  tangent: { layer: 'TANGENT', dash: '8 2 2 2', widthMm: 0.18 },
  section: { layer: 'SECTION', widthMm: 0.7 },
  centre: { layer: 'CENTRE', dash: '12 3 3 3', widthMm: 0.18 },
  sketch: { layer: 'SKETCH', dash: '2 2', widthMm: 0.18 },
  cosmetic: { layer: 'COSMETIC', dash: '6 2', widthMm: 0.18 },
};

export interface ViewContext {
  design: CadDesign;
  drawing: CadDrawing;
  result: CadRecomputeResult;
  triangles: Triangle[];
  warnings: string[];
  properties: Record<string, string>;
}

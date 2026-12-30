import type { CadDrawing } from '../cad-types';
import type { DrawingBomRow } from './drawings';

/** Renumber balloon annotations to match BOM item order. */
export function renumberBalloons(drawing: CadDrawing, bom: DrawingBomRow[]): CadDrawing {
  const byInstance = new Map(
    bom.filter((r) => r.instanceId).map((r) => [r.instanceId as string, r.item]),
  );
  return {
    ...drawing,
    annotations: drawing.annotations.map((annotation) => {
      if (annotation.kind !== 'balloon') return annotation;
      const item =
        (annotation.instanceId ? byInstance.get(annotation.instanceId) : undefined) ??
        annotation.bomItem;
      return item === undefined ? annotation : { ...annotation, bomItem: item };
    }),
  };
}

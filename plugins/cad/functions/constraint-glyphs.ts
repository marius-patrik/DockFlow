import { type CadConstraint, type CadSketchEntity, constraintEntityIndexes } from '../cad-types';
import { entityPoint } from './entity-point';
import { CONSTRAINT_GLYPHS, type ConstraintGlyph, type SketchPoint } from './sketch-dimensions';

/** Glyph placement at the constrained geometry (midpoint of anchors). */
export function constraintGlyphs(
  entities: CadSketchEntity[],
  constraints: CadConstraint[],
): ConstraintGlyph[] {
  return constraints.map((constraint) => {
    const indexes = constraintEntityIndexes(constraint).filter((i) => entities[i]);
    const anchors = indexes.map((i) => entityPoint(entities[i]!, 'mid'));
    const position: SketchPoint =
      anchors.length > 0
        ? [
            anchors.reduce((s, p) => s + p[0], 0) / anchors.length,
            anchors.reduce((s, p) => s + p[1], 0) / anchors.length,
          ]
        : [0, 0];
    return {
      id: constraint.id,
      kind: constraint.kind,
      glyph: CONSTRAINT_GLYPHS[constraint.kind],
      position,
      highlightEntities: indexes,
    };
  });
}

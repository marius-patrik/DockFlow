import { SHAPE_CATALOGUE, type ShapeDefinition } from './shapes';

export function shapeDefinition(id: string): ShapeDefinition {
  return SHAPE_CATALOGUE.find((entry) => entry.id === id) ?? SHAPE_CATALOGUE[6]!;
}

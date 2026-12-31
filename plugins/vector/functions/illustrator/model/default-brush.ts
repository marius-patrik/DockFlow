import { type BrushDef, newId } from './model-entities';
import type { BrushKind } from './model-types';

export function defaultBrush(kind: BrushKind, name = 'New brush'): BrushDef {
  return {
    id: newId('brush'),
    name,
    kind,
    angle: 45,
    roundness: 25,
    diameter: 12,
    variation: 'fixed',
    variationAmount: 50,
    size: 100,
    spacing: 120,
    scatter: 0,
    rotation: 0,
    rotationRelative: 'path',
    direction: 'left-to-right',
    scaleMode: 'stretch',
    overlap: 'none',
    fit: 'stretch',
    tileScale: 100,
    bristleShape: 'round',
    bristleLength: 100,
    density: 60,
    thickness: 50,
    paintOpacity: 80,
    stiffness: 50,
    colorization: 'tints',
  };
}

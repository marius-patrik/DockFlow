import type { BlenderGreasePencilMaterial } from '../scene-types';
import { uid } from './uid';

export function defaultGreasePencilMaterial(name = 'Material'): BlenderGreasePencilMaterial {
  return {
    id: uid('gp-material'),
    name,
    showStroke: true,
    strokeColor: [0, 0, 0, 1],
    strokeStyle: 'solid',
    showFill: true,
    fillColor: [0.8, 0.2, 0.2, 1],
    fillStyle: 'solid',
    holdout: false,
    selfOverlap: true,
  };
}

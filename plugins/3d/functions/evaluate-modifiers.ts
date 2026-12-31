import type { LatticeDeformContext } from './evaluate-lattice';
import { evaluateModifier } from './evaluate-modifier';
import { clone } from './evaluate-modifiers-clone';
import type { BlenderMesh, BlenderModifier } from './scene-types';

export function evaluateModifiers(
  mesh: BlenderMesh,
  modifiers: BlenderModifier[] = [],
  context?: LatticeDeformContext,
): BlenderMesh {
  return modifiers.reduce(
    (current, modifier) => evaluateModifier(current, modifier, context),
    clone(mesh),
  );
}
export { defaultModifier } from './default-modifier';

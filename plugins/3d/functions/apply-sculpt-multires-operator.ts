import { multiresOf } from './multires-of';
import type { BlenderMesh, BlenderMultires, BlenderMultiresLevel, Vec3 } from './scene-types';
import {
  MULTIRES_MAX_LEVELS,
  MULTIRES_MAX_VERTICES,
  type SculptMultiresOperator,
} from './sculpt-multires';
import { captureDisplacements } from './sculpt-multires-capture-displacements';
import { clamp } from './sculpt-multires-clamp';
import { levelFromMesh } from './sculpt-multires-level-from-mesh';
import { meshFromLevel } from './sculpt-multires-mesh-from-level';
import { propagateHigher } from './sculpt-multires-propagate-higher';
import { unsubdivideLevel } from './sculpt-multires-unsubdivide-level';
import { subdivideLevel } from './subdivide-level';

function ensureMultires(mesh: BlenderMesh): BlenderMultires {
  return (
    multiresOf(mesh) ?? {
      levels: [levelFromMesh(mesh)],
      sculptLevel: 0,
      previewLevel: 0,
      renderLevel: 0,
      subdivisionType: 'catmullClark',
    }
  );
}

/** Reshape: lower levels take the sculpted shape (original-vertex
 * prefix extraction per level), higher displacements preserved. */
function reshape(multires: BlenderMultires): void {
  for (let k = multires.sculptLevel - 1; k >= 0; k--) {
    const upper = multires.levels[k + 1] as BlenderMultiresLevel;
    const lower = multires.levels[k] as BlenderMultiresLevel;
    lower.vertices = upper.vertices.slice(0, lower.vertices.length).map((v) => [...v] as Vec3);
  }
  propagateHigher(multires, multires.sculptLevel);
}

/** Rebuild subdivisions: reconstruct the stack from the highest
 * level by repeated unsubdivision; top shape preserved exactly. */
function rebuildSubdivisions(multires: BlenderMultires): void {
  const top = multires.levels.length - 1;
  const rebuilt: BlenderMultiresLevel[] = [multires.levels[top] as BlenderMultiresLevel];
  let cursor = rebuilt[0] as BlenderMultiresLevel;
  while (rebuilt.length <= MULTIRES_MAX_LEVELS) {
    const lower = unsubdivideLevel(cursor);
    if (!lower) break;
    rebuilt.unshift(lower);
    cursor = lower;
  }
  if (rebuilt.length === 1) {
    throw new Error('Highest level is not a subdivision; nothing to rebuild');
  }
  multires.levels = rebuilt;
  multires.sculptLevel = rebuilt.length - 1;
  multires.previewLevel = multires.sculptLevel;
  multires.renderLevel = multires.sculptLevel;
}

/** Apply a multires operator. Throws with a plain message when the
 * operator does not apply (no higher level, vertex cap, …) so the
 * panel/MCP caller sees why instead of a silent no-op. */
export function applySculptMultiresOperator(
  mesh: BlenderMesh,
  operator: SculptMultiresOperator,
  level?: number,
): BlenderMesh {
  const multires = ensureMultires(mesh);
  const displacements = captureDisplacements(multires, multires.sculptLevel);
  // The editable mesh is the truth for the sculpt level.
  multires.levels[multires.sculptLevel] = levelFromMesh(mesh);
  const top = multires.levels.length - 1;
  if (
    operator === 'subdivide' ||
    operator === 'subdivideSimple' ||
    operator === 'deleteHigher' ||
    operator.startsWith('set')
  ) {
    propagateHigher(multires, multires.sculptLevel, displacements);
  }
  switch (operator) {
    case 'subdivide':
    case 'subdivideSimple': {
      if (multires.levels.length > MULTIRES_MAX_LEVELS) {
        throw new Error(`Multires is capped at ${MULTIRES_MAX_LEVELS} subdivision levels`);
      }
      multires.subdivisionType = operator === 'subdivideSimple' ? 'simple' : 'catmullClark';
      const highest = multires.levels[top] as BlenderMultiresLevel;
      const { level: next } = subdivideLevel(highest, multires.subdivisionType);
      if (next.vertices.length > MULTIRES_MAX_VERTICES) {
        throw new Error(
          `Subdividing would exceed the ${MULTIRES_MAX_VERTICES} vertex multires cap`,
        );
      }
      multires.levels.push(next);
      multires.sculptLevel = multires.levels.length - 1;
      multires.previewLevel = multires.sculptLevel;
      multires.renderLevel = multires.sculptLevel;
      break;
    }
    case 'deleteHigher': {
      if (multires.sculptLevel >= top) throw new Error('No higher multires level to delete');
      multires.levels = multires.levels.slice(0, multires.sculptLevel + 1);
      multires.previewLevel = Math.min(multires.previewLevel, multires.sculptLevel);
      multires.renderLevel = Math.min(multires.renderLevel, multires.sculptLevel);
      break;
    }
    case 'deleteLower': {
      if (multires.sculptLevel === 0) throw new Error('No lower multires level to delete');
      multires.levels = multires.levels.slice(multires.sculptLevel);
      multires.previewLevel = Math.max(0, multires.previewLevel - multires.sculptLevel);
      multires.renderLevel = Math.max(0, multires.renderLevel - multires.sculptLevel);
      multires.sculptLevel = 0;
      break;
    }
    case 'reshape':
      reshape(multires);
      break;
    case 'applyBase': {
      // Only the base mesh takes the sculpted shape (prefix
      // extraction through every level below sculpt); intermediate
      // and higher levels keep their exact stored shape.
      if (multires.sculptLevel === 0) throw new Error('Apply base needs a sculpt level above 0');
      const sculpt = multires.levels[multires.sculptLevel] as BlenderMultiresLevel;
      const base = multires.levels[0] as BlenderMultiresLevel;
      base.vertices = sculpt.vertices.slice(0, base.vertices.length).map((v) => [...v] as Vec3);
      break;
    }
    case 'rebuildSubdivisions':
      rebuildSubdivisions(multires);
      break;
    case 'unsubdivide': {
      const current = multires.levels[multires.sculptLevel] as BlenderMultiresLevel;
      const lower = unsubdivideLevel(current);
      if (!lower) {
        throw new Error('Current topology is not a subdivision; cannot unsubdivide');
      }
      multires.levels.splice(multires.sculptLevel, 0, lower);
      multires.sculptLevel += 1;
      multires.previewLevel += 1;
      multires.renderLevel += 1;
      break;
    }
    case 'setSculptLevel':
    case 'setPreviewLevel':
    case 'setRenderLevel': {
      const target = Math.round(clamp(level ?? multires.sculptLevel, 0, top));
      if (operator === 'setSculptLevel') multires.sculptLevel = target;
      if (operator === 'setPreviewLevel') multires.previewLevel = target;
      if (operator === 'setRenderLevel') multires.renderLevel = target;
      break;
    }
  }
  return meshFromLevel(mesh, multires, multires.sculptLevel);
}

import type { MetaballFamily } from './evaluate-metaball';
import { rotate } from './evaluate-metaball-rotate';
import { rotateInverse } from './evaluate-metaball-rotate-inverse';
import { sub } from './evaluate-metaball-sub';
import { metaballFamilyName } from './metaball-family-name';
import type {
  BlenderMetaballElement,
  BlenderObject,
  BlenderSceneDocument,
  BlenderTransform,
  Vec3,
} from './scene-types';

function applyTransform(transform: BlenderTransform, point: Vec3): Vec3 {
  const scaled: Vec3 = [
    point[0] * transform.scale[0],
    point[1] * transform.scale[1],
    point[2] * transform.scale[2],
  ];
  const rotated = rotate(transform.rotation, scaled);
  return [
    rotated[0] + transform.position[0],
    rotated[1] + transform.position[1],
    rotated[2] + transform.position[2],
  ];
}

function invertTransform(transform: BlenderTransform, point: Vec3): Vec3 {
  const unrotated = rotateInverse(transform.rotation, sub(point, transform.position));
  return [
    unrotated[0] / (transform.scale[0] || 1),
    unrotated[1] / (transform.scale[1] || 1),
    unrotated[2] / (transform.scale[2] || 1),
  ];
}

const meanScale = (transform: BlenderTransform): number =>
  (Math.abs(transform.scale[0]) + Math.abs(transform.scale[1]) + Math.abs(transform.scale[2])) / 3;

/** Resolve the family an object belongs to. The basis is the member
 * with the shortest name (ties: first in document order); it owns the
 * threshold/resolution/display and the rendered surface. Element
 * centres are carried through world space into basis-local space and
 * radii rescaled by the mean-scale ratio; element orientation keeps
 * its own rotation (object rotation of non-basis members moves their
 * centres but does not reorient their cores). */
export function metaballFamily(
  document: BlenderSceneDocument,
  object: BlenderObject,
): MetaballFamily | null {
  if (object.kind !== 'metaball' || !object.metaball) return null;
  const family = metaballFamilyName(object.name);
  const members = document.objects.filter(
    (candidate) =>
      candidate.kind === 'metaball' &&
      candidate.metaball &&
      metaballFamilyName(candidate.name) === family,
  );
  const basis = [...members].sort((a, b) => a.name.length - b.name.length)[0] as BlenderObject;
  const elements: BlenderMetaballElement[] = [];
  const ordered = [basis, ...members.filter((member) => member.id !== basis.id)];
  for (const member of ordered) {
    const scaleRatio = meanScale(member.transform) / (meanScale(basis.transform) || 1);
    for (const element of member.metaball?.elements ?? []) {
      if (member.id === basis.id) {
        elements.push(element);
      } else {
        const world = applyTransform(member.transform, element.co);
        elements.push({
          ...element,
          co: invertTransform(basis.transform, world),
          radius: element.radius * scaleRatio,
          size: element.size.map((value) => value * scaleRatio) as Vec3,
        });
      }
    }
  }
  return { basis, elements, memberIds: members.map((member) => member.id) };
}

import type { CadFormBody } from '../../cad-types';
import { cloneBody } from './clone-body';
import type { Vec3 } from './form-types';
import { reflect } from './reflect';
import { rotateAbout } from './rotate-about';
import { weldCoincident } from './weld-coincident';

/** Expand mirror/circular symmetry copies and weld the seams. */
export function expandFormSymmetry(body: CadFormBody): CadFormBody {
  const symmetry = body.symmetry;
  if (!symmetry) return cloneBody(body);
  const transforms: Array<(point: Vec3) => Vec3> =
    symmetry.kind === 'mirror'
      ? [(p) => p, (p) => reflect(p, symmetry.plane)]
      : Array.from(
          { length: symmetry.count },
          (_, i) => (p: Vec3) =>
            rotateAbout(p, [0, 0, 0], symmetry.axis, (360 * i) / symmetry.count),
        );
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const creases: Array<[number, number]> = [];
  transforms.forEach((transform, copy) => {
    const base = vertices.length;
    for (const vertex of body.vertices) vertices.push(transform(vertex));
    for (const face of body.faces) {
      const mapped = face.map((i) => base + i);
      faces.push(copy && symmetry.kind === 'mirror' ? [...mapped].reverse() : mapped);
    }
    for (const [a, b] of body.creases ?? []) creases.push([base + a, base + b]);
  });
  return weldCoincident({ ...cloneBody(body), vertices, faces, creases, symmetry: null });
}

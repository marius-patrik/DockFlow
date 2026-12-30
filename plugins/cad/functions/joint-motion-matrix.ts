import type { CadJoint } from '../cad-types';
import type { CadMatrix } from './assembly';
import { normalize } from './assembly-normalize';
import { rad } from './assembly-rad';
import { rotationX } from './assembly-rotation-x';
import { rotationY } from './assembly-rotation-y';
import { rotationZ } from './assembly-rotation-z';
import { translationMatrix } from './assembly-translation-matrix';
import { identityMatrix } from './identity-matrix';
import { multiplyMatrix } from './multiply-matrix';

/** Rotation about an arbitrary axis through a point (Rodrigues). */
function axisRotation(
  axis: [number, number, number],
  origin: [number, number, number],
  degrees: number,
): CadMatrix {
  const [x, y, z] = normalize(axis, 'joint axis');
  const c = Math.cos(rad(degrees));
  const s = Math.sin(rad(degrees));
  const t = 1 - c;
  const r: CadMatrix = [
    t * x * x + c,
    t * x * y - s * z,
    t * x * z + s * y,
    0,
    t * x * y + s * z,
    t * y * y + c,
    t * y * z - s * x,
    0,
    t * x * z - s * y,
    t * y * z + s * x,
    t * z * z + c,
    0,
    0,
    0,
    0,
    1,
  ];
  const toOrigin = translationMatrix([-origin[0], -origin[1], -origin[2]]);
  return multiplyMatrix(translationMatrix(origin), multiplyMatrix(r, toOrigin));
}

/** Motion matrix for a joint at the given (already clamped) values. */
export function jointMotionMatrix(joint: CadJoint, values: [number, number, number]): CadMatrix {
  const axis = normalize(joint.axis, 'joint axis');
  const [v0, v1, v2] = values;
  switch (joint.type) {
    case 'rigid':
      return identityMatrix();
    case 'revolute':
      return axisRotation(axis, joint.origin, v0);
    case 'slider':
      return translationMatrix([axis[0] * v0, axis[1] * v0, axis[2] * v0]);
    case 'cylindrical':
      return multiplyMatrix(
        translationMatrix([axis[0] * v1, axis[1] * v1, axis[2] * v1]),
        axisRotation(axis, joint.origin, v0),
      );
    case 'pin-slot': {
      const slot = normalize(joint.slotDirection ?? axis, 'slot direction');
      return multiplyMatrix(
        translationMatrix([slot[0] * v1, slot[1] * v1, slot[2] * v1]),
        axisRotation(axis, joint.origin, v0),
      );
    }
    case 'planar': {
      const seed: [number, number, number] = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const u = normalize(
        [
          axis[1] * seed[2] - axis[2] * seed[1],
          axis[2] * seed[0] - axis[0] * seed[2],
          axis[0] * seed[1] - axis[1] * seed[0],
        ],
        'planar u axis',
      );
      const w: [number, number, number] = [
        axis[1] * u[2] - axis[2] * u[1],
        axis[2] * u[0] - axis[0] * u[2],
        axis[0] * u[1] - axis[1] * u[0],
      ];
      return multiplyMatrix(
        translationMatrix([u[0] * v0 + w[0] * v1, u[1] * v0 + w[1] * v1, u[2] * v0 + w[2] * v1]),
        axisRotation(axis, joint.origin, v2),
      );
    }
    case 'ball': {
      const rotation = multiplyMatrix(rotationZ(v2), multiplyMatrix(rotationY(v1), rotationX(v0)));
      return multiplyMatrix(
        translationMatrix(joint.origin),
        multiplyMatrix(
          rotation,
          translationMatrix([-joint.origin[0], -joint.origin[1], -joint.origin[2]]),
        ),
      );
    }
  }
}

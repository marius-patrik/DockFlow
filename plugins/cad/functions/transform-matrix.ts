import type { CadTransform } from '../cad-types';
import type { CadMatrix } from './assembly';
import { rotationX } from './assembly-rotation-x';
import { rotationY } from './assembly-rotation-y';
import { rotationZ } from './assembly-rotation-z';
import { translationMatrix } from './assembly-translation-matrix';
import { multiplyMatrix } from './multiply-matrix';

export function transformMatrix(transform: CadTransform): CadMatrix {
  const [rx, ry, rz] = transform.rotation;
  const rotation = multiplyMatrix(rotationZ(rz), multiplyMatrix(rotationY(ry), rotationX(rx)));
  return multiplyMatrix(translationMatrix(transform.translation), rotation);
}

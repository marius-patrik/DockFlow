import type { CadFormBody } from '../../cad-types';
import { expandFormSymmetry } from './expand-form-symmetry';

/** Clear symmetry: bake the expanded copies into the stored net. */
export function clearFormSymmetry(body: CadFormBody): CadFormBody {
  return expandFormSymmetry(body);
}

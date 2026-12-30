import type { CadFormBody } from '../../cad-types';
import type { FormNet } from './form-types';

export function isFormBody(input: FormNet | CadFormBody): input is CadFormBody {
  return (
    'symmetry' in input ||
    'displayMode' in input ||
    (Array.isArray(input.creases) && input.creases.some((crease) => Array.isArray(crease)))
  );
}

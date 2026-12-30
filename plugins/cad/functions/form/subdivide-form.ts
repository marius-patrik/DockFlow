import type { CadFormBody } from '../../cad-types';
import type { FormNet } from './form-types';
import { isFormBody } from './is-form-body';
import { subdivideFormBody } from './subdivide-form-body';
import { subdivideFormNet } from './subdivide-form-net';

export function subdivideForm<T extends FormNet | CadFormBody>(input: T, levels = 1): T {
  return (isFormBody(input) ? subdivideFormBody(input, levels) : subdivideFormNet(input)) as T;
}

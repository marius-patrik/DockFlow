import type { CadFormBody } from '../../cad-types';
import type { FormNet } from './form-types';
import { interpolateFormBody } from './interpolate-form-body';
import { interpolateFormNet } from './interpolate-form-net';
import { isFormBody } from './is-form-body';

export function interpolateForm<T extends FormNet | CadFormBody>(
  input: T,
  levels?: number,
): T extends FormNet ? FormNet : ReturnType<typeof interpolateFormBody> {
  return (
    isFormBody(input)
      ? interpolateFormBody(input, levels ?? 2)
      : interpolateFormNet(input, levels ?? 1)
  ) as T extends FormNet ? FormNet : ReturnType<typeof interpolateFormBody>;
}

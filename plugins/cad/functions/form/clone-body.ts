import type { CadFormBody } from '../../cad-types';
import { normalizeFormBody } from './normalize-form-body';

export const cloneBody = (body: CadFormBody): CadFormBody =>
  normalizeFormBody(JSON.parse(JSON.stringify(body))).body;

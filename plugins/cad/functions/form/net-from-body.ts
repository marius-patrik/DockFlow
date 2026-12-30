import type { CadFormBody } from '../../cad-types';
import { edgeKey } from './edge-key';
import type { FormNet } from './form-types';

export const netFromBody = (body: CadFormBody): FormNet => ({
  vertices: body.vertices,
  faces: body.faces,
  creases: (body.creases ?? []).map(([a, b]) => edgeKey(a, b)),
});

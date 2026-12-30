import type { CadFormBody } from '../../cad-types';
import { cloneBody } from './clone-body';
import { formEdges } from './form-edges';
import { weldFormVertices } from './weld-form-vertices';

export function mergeFormEdges(
  body: CadFormBody,
  edgeA: number,
  edgeB: number,
): { body: CadFormBody; warnings: string[] } {
  const edges = formEdges(body);
  const first = edges[edgeA];
  const second = edges[edgeB];
  if (!first || !second || edgeA === edgeB) {
    return { body: cloneBody(body), warnings: ['merge edges needs two distinct edges'] };
  }
  const step = weldFormVertices(body, first.a, second.b);
  return weldFormVertices(step.body, first.b, second.a);
}

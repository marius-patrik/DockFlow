import type { CadFormBody } from '../../cad-types';
import { cloneBody } from './clone-body';

/** Bridge two faces: remove both, quad-strip their loops together. */
export function bridgeForm(
  body: CadFormBody,
  faceA: number,
  faceB: number,
): { body: CadFormBody; warnings: string[] } {
  const a = body.faces[faceA];
  const b = body.faces[faceB];
  if (!a || !b || faceA === faceB || a.length !== b.length) {
    return { body: cloneBody(body), warnings: ['bridge needs two distinct equal-count faces'] };
  }
  const reversed = [...b].reverse();
  const faces = body.faces.filter((_, i) => i !== faceA && i !== faceB);
  a.forEach((corner, i) => {
    const next = a[(i + 1) % a.length] as number;
    faces.push([corner, next, reversed[(i + 1) % a.length] as number, reversed[i] as number]);
  });
  return { body: { ...cloneBody(body), faces }, warnings: [] };
}

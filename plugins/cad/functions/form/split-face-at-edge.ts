import type { FormNet } from './form-types';

export function splitFaceAtEdge(net: FormNet, a: number, b: number, mid: number): void {
  net.faces = net.faces.flatMap((face) => {
    const ia = face.indexOf(a);
    const ib = face.indexOf(b);
    if (ia < 0 || ib < 0 || face.length < 3) return [face];
    const withMid: number[] = [];
    for (let i = 0; i < face.length; i++) {
      withMid.push(face[i] as number);
      const next = face[(i + 1) % face.length] as number;
      if ((face[i] === a && next === b) || (face[i] === b && next === a)) withMid.push(mid);
    }
    return [withMid];
  });
}

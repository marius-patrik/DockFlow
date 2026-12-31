import type { AdditiveShape, Vec3 } from './additive-catalogue';
import { heightfieldModel } from './heightfield-model';

/** Sampled surface points with outward normals for orientation scoring. */
export function shapeSamples(shape: AdditiveShape): Array<{ p: Vec3; n: Vec3 }> {
  const [sx, sy, sz] = shape.sizeMm;
  const samples: Array<{ p: Vec3; n: Vec3 }> = [];
  if (shape.kind === 'box') {
    const faces: Array<{ n: Vec3; at: (u: number, v: number) => Vec3 }> = [
      { n: [0, 0, 1], at: (u, v) => [u * sx, v * sy, sz] },
      { n: [0, 0, -1], at: (u, v) => [u * sx, v * sy, 0] },
      { n: [1, 0, 0], at: (u, v) => [sx, u * sy, v * sz] },
      { n: [-1, 0, 0], at: (u, v) => [0, u * sy, v * sz] },
      { n: [0, 1, 0], at: (u, v) => [u * sx, sy, v * sz] },
      { n: [0, -1, 0], at: (u, v) => [u * sx, 0, v * sz] },
    ];
    for (const face of faces)
      for (let i = 0; i <= 8; i++)
        for (let j = 0; j <= 8; j++) samples.push({ p: face.at(i / 8, j / 8), n: face.n });
    return samples;
  }
  if (shape.kind === 'cylinder' || shape.kind === 'sphere') {
    const r = sx / 2;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      if (shape.kind === 'cylinder') {
        for (let j = 0; j <= 8; j++)
          samples.push({
            p: [sx / 2 + Math.cos(a) * r, sy / 2 + Math.sin(a) * r, (j / 8) * sz],
            n: [Math.cos(a), Math.sin(a), 0],
          });
        samples.push({
          p: [sx / 2 + Math.cos(a) * r * 0.7, sy / 2 + Math.sin(a) * r * 0.7, sz],
          n: [0, 0, 1],
        });
        samples.push({
          p: [sx / 2 + Math.cos(a) * r * 0.7, sy / 2 + Math.sin(a) * r * 0.7, 0],
          n: [0, 0, -1],
        });
      } else {
        for (let j = 1; j < 12; j++) {
          const phi = (j / 12) * Math.PI;
          const n: Vec3 = [Math.sin(phi) * Math.cos(a), Math.sin(phi) * Math.sin(a), Math.cos(phi)];
          samples.push({
            p: [sx / 2 + n[0] * r, sy / 2 + n[1] * (sy / 2), sz / 2 + n[2] * (sz / 2)],
            n,
          });
        }
      }
    }
    return samples;
  }
  // Heightfield solid: top surface samples + flat base.
  const model = heightfieldModel(shape);
  const steps = 24;
  for (let j = 0; j <= steps; j++)
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * sx;
      const y = (j / steps) * sy;
      samples.push({ p: [x, y, model.height(x, y)], n: model.normal(x, y) });
      samples.push({ p: [x, y, 0], n: [0, 0, -1] });
    }
  return samples;
}

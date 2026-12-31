import type { Vec3 } from './scene-types';
import type { BrushTexture } from './sculpt-texture';
import { clamp } from './sculpt-texture-clamp';
import { fract } from './sculpt-texture-fract';
import { valueNoise } from './sculpt-texture-value-noise';

/** Sample the pattern at texture-space (u, v) — already scaled,
 * rotated and offset — plus the 3D point for '3d' mapping. */
function samplePattern(texture: BrushTexture, u: number, v: number, point3d: Vec3): number {
  switch (texture.kind) {
    case 'checker':
      return (Math.floor(u) + Math.floor(v)) % 2 === 0 ? 1 : 0;
    case 'stripes':
      return 0.5 + 0.5 * Math.sin(u * Math.PI * 2);
    case 'rings':
      return 0.5 + 0.5 * Math.sin(Math.hypot(u - 0.5, v - 0.5) * Math.PI * 2);
    case 'noise':
      return texture.mapping === '3d'
        ? valueNoise(point3d[0], point3d[1], point3d[2])
        : valueNoise(u, v, 0);
    case 'image': {
      const image = texture.image;
      if (!image) return 1;
      const wrap = texture.mapping !== 'stencil';
      const su = wrap ? fract(u) : u;
      const sv = wrap ? fract(v) : v;
      if (su < 0 || su > 1 || sv < 0 || sv > 1) return 0;
      // Bilinear sample, texel centres at (i + 0.5) / size.
      const x = su * image.width - 0.5;
      const y = sv * image.height - 0.5;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = x - x0;
      const fy = y - y0;
      const texel = (tx: number, ty: number) => {
        const cx = wrap
          ? ((tx % image.width) + image.width) % image.width
          : Math.min(image.width - 1, Math.max(0, tx));
        const cy = wrap
          ? ((ty % image.height) + image.height) % image.height
          : Math.min(image.height - 1, Math.max(0, ty));
        return image.data[cy * image.width + cx] ?? 0;
      };
      const top = texel(x0, y0) * (1 - fx) + texel(x0 + 1, y0) * fx;
      const bottom = texel(x0, y0 + 1) * (1 - fx) + texel(x0 + 1, y0 + 1) * fx;
      return top * (1 - fy) + bottom * fy;
    }
    default:
      return 1;
  }
}

/** Tangent basis for a dab normal (stable unless normal is ±Y). */
function tangentBasis(normal: Vec3): [Vec3, Vec3] {
  const helper: Vec3 = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1];
  const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const normalize = (v: Vec3): Vec3 => {
    const length = Math.hypot(...v) || 1;
    return [v[0] / length, v[1] / length, v[2] / length];
  };
  const tangent = normalize(cross(normal, helper));
  return [tangent, cross(normal, tangent)];
}

/** Weight multiplier 0..1 for one vertex under one dab. `radius`
 * is the effective dab radius. Returns 1 when no texture is set. */
export function brushTextureWeight(
  texture: BrushTexture | undefined,
  vertex: Vec3,
  dabCo: Vec3,
  dabNormal: Vec3,
  radius: number,
): number {
  if (!texture || texture.kind === 'none' || texture.strength <= 0) return 1;
  let u: number;
  let v: number;
  let point3d: Vec3 = vertex;
  if (texture.mapping === '3d') {
    const s = texture.scale;
    point3d = [vertex[0] * s + texture.offset[0], vertex[1] * s + texture.offset[1], vertex[2] * s];
    u = point3d[0];
    v = point3d[1];
    // Checker/stripes/rings in 3D use the XY projection of the
    // scaled point; noise uses the full 3D point.
    if (texture.kind === 'rings') {
      u = Math.hypot(point3d[0], point3d[1], point3d[2]);
      v = 0.5;
    }
  } else {
    const [tangent, bitangent] = tangentBasis(dabNormal);
    const rel: Vec3 = [vertex[0] - dabCo[0], vertex[1] - dabCo[1], vertex[2] - dabCo[2]];
    const diameter = Math.max(radius * 2, 1e-6);
    let pu = (rel[0] * tangent[0] + rel[1] * tangent[1] + rel[2] * tangent[2]) / diameter + 0.5;
    let pv =
      (rel[0] * bitangent[0] + rel[1] * bitangent[1] + rel[2] * bitangent[2]) / diameter + 0.5;
    if (texture.mapping === 'stencil' && (pu < 0 || pu > 1 || pv < 0 || pv > 1)) {
      return 1 - texture.strength;
    }
    const angle = (texture.rotation * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const ru = (pu - 0.5) * cos - (pv - 0.5) * sin + 0.5;
    const rv = (pu - 0.5) * sin + (pv - 0.5) * cos + 0.5;
    pu = ru;
    pv = rv;
    u = pu * texture.scale + texture.offset[0];
    v = pv * texture.scale + texture.offset[1];
    if (texture.kind === 'rings') {
      // Rings are centred on the footprint: scale = ring count.
      u = Math.hypot(pu - 0.5, pv - 0.5) * 2 * texture.scale + 0.5;
      v = 0.5;
    }
  }
  let sampled = clamp(samplePattern(texture, u, v, point3d), 0, 1);
  if (texture.invert) sampled = 1 - sampled;
  return 1 - texture.strength + texture.strength * sampled;
}

import { clamp } from './clamp';
import { lerp } from './lerp';
import { mix3 } from './mix3';
import type { ShaderClosure } from './shader-evaluate-shared';

export function blendClosures(a: ShaderClosure, b: ShaderClosure, fac: number): ShaderClosure {
  const t = clamp(fac);
  const num = (x: number, y: number) => lerp(x, y, t);
  return {
    baseColor: mix3(a.baseColor, b.baseColor, t),
    metallic: num(a.metallic, b.metallic),
    roughness: num(a.roughness, b.roughness),
    ior: num(a.ior, b.ior),
    alpha: num(a.alpha, b.alpha),
    transmissionWeight: num(a.transmissionWeight, b.transmissionWeight),
    emissionColor: mix3(a.emissionColor, b.emissionColor, t),
    emissionStrength: num(a.emissionStrength, b.emissionStrength),
    subsurfaceWeight: num(a.subsurfaceWeight, b.subsurfaceWeight),
    sheenWeight: num(a.sheenWeight, b.sheenWeight),
    coatWeight: num(a.coatWeight, b.coatWeight),
    volumeColor: mix3(a.volumeColor, b.volumeColor, t),
    volumeDensity: num(a.volumeDensity, b.volumeDensity),
    weight: num(a.weight, b.weight),
  };
}

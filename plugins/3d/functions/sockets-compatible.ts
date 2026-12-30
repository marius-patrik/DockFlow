import type { BlenderSocketType } from './scene-types';

export function socketsCompatible(from: BlenderSocketType, to: BlenderSocketType): boolean {
  if (from === 'shader' || to === 'shader') return from === to;
  return true; // float/color/vector convert implicitly, as in Blender
}

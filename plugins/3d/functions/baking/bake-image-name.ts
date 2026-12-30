import type { BakeType } from './baking-types';

export function bakeImageName(
  pattern: string,
  vars: { object: string; material: string; type: BakeType; tile: number },
): string {
  const name = pattern
    .replaceAll('{object}', vars.object)
    .replaceAll('{material}', vars.material)
    .replaceAll('{type}', vars.type)
    .replaceAll('{tile}', String(vars.tile))
    .replace(/[^\w .()-]+/g, '_')
    .trim();
  return name || `${vars.object}_${vars.type}`;
}

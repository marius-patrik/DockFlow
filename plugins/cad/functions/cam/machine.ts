import type { CadCamMachine } from '../../cad-types';

export function machine(
  id: string,
  name: string,
  kind: CadCamMachine['kind'],
  axes: CadCamMachine['axes'],
  travelMm: [number, number, number],
  maxSpindleRpm: number,
  maxFeedMmMin: number,
  postId: CadCamMachine['postId'],
): CadCamMachine {
  return { id, name, kind, axes, travelMm, maxSpindleRpm, maxFeedMmMin, postId };
}

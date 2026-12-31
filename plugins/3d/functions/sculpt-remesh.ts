import type { BlenderMesh } from './scene-types';
import { cloneSculptMesh } from './sculpt';

export const cloneMesh = cloneSculptMesh;

export type SculptData = NonNullable<BlenderMesh['sculpt']>;
export { dynamicTopology } from './dynamic-topology';

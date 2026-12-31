import type { VolumeGridType } from './scene-types';

export const gridComponents = (type: VolumeGridType) => (type === 'float' ? 1 : 3);

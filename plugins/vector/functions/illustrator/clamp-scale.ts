import { clamp } from './view-system-clamp';

export const clampScale = (scale: number): number => clamp(scale, 0.01, 64);

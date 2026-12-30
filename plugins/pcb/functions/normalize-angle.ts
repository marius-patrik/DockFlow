import { round6 } from './placement-round6';

export const normalizeAngle = (angle: number) => round6(((angle % 360) + 360) % 360);

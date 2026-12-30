import type { Vec } from '../../../functions/illustrator/model';

export const unit = (dx: number, dy: number): Vec => {
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
};

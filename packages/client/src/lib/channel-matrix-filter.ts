import { clamp } from './video-audio-clamp';
import { num } from './video-audio-num';

/** §34 channel remapping matrix (2 out × 8 in) as a pan filter. */
export function channelMatrixFilter(matrix: number[]): string {
  const cell = (row: number, col: number) => clamp(matrix[row * 8 + col], -2, 2, 0);
  const expr = (row: number) => {
    const terms = Array.from({ length: 8 }, (_, col) => ({ col, gain: cell(row, col) }))
      .filter(({ gain }) => gain !== 0)
      .map(({ col, gain }) => `${num(gain, 3)}*c${col}`);
    return terms.length > 0 ? terms.join('+').replace(/\+-/g, '-') : '0*c0';
  };
  return `pan=stereo|c0=${expr(0)}|c1=${expr(1)}`;
}

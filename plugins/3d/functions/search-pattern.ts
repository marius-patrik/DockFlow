import { patchNcc } from './patch-ncc';
import { patchSad } from './patch-sad';

/** Best match of `pattern` (pw×ph) inside `image` (iw×ih) within a
 * search window around (cx, cy). Returns centre + score. */
export function searchPattern(
  image: number[],
  iw: number,
  ih: number,
  pattern: number[],
  pw: number,
  ph: number,
  cx: number,
  cy: number,
  searchRadius: number,
  matching: 'sad' | 'ncc',
): { x: number; y: number; score: number } {
  let best = { x: cx, y: cy, score: matching === 'sad' ? Infinity : -Infinity };
  const hw = Math.floor(pw / 2);
  const hh = Math.floor(ph / 2);
  for (
    let y = Math.max(hh, cy - searchRadius);
    y <= Math.min(ih - 1 - hh, cy + searchRadius);
    y++
  ) {
    for (
      let x = Math.max(hw, cx - searchRadius);
      x <= Math.min(iw - 1 - hw, cx + searchRadius);
      x++
    ) {
      const patch: number[] = [];
      for (let py = 0; py < ph; py++)
        for (let px = 0; px < pw; px++) patch.push(image[(y - hh + py) * iw + (x - hw + px)] ?? 0);
      const score = matching === 'sad' ? patchSad(pattern, patch) : patchNcc(pattern, patch);
      if (matching === 'sad' ? score < best.score : score > best.score) best = { x, y, score };
    }
  }
  return best;
}

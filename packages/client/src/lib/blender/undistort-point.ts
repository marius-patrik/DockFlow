import { distortPoint } from './distort-point';
import type { Distortion, Point } from './tracking';

/** Iterative inverse of distortPoint. */
export function undistortPoint(p: Point, d: Distortion, centre: Point = { x: 0.5, y: 0.5 }): Point {
  let guess = { ...p };
  for (let i = 0; i < 20; i++) {
    const distorted = distortPoint(guess, d, centre);
    const dx = p.x - distorted.x;
    const dy = p.y - distorted.y;
    guess = { x: guess.x + dx, y: guess.y + dy };
    if (Math.hypot(dx, dy) < 1e-10) break;
  }
  return guess;
}

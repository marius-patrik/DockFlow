import type { BlenderPaintData } from '../scene-types';
import { clamp } from './paint-types';

/** Renormalise one vertex across unlocked groups (auto-normalize +
 * normalize-all share this). Locked groups keep their weight and
 * the remainder is distributed over the unlocked ones. */
export function normalizeVertex(data: BlenderPaintData, vertex: number): void {
  const lockedSum = data.vertexGroups
    .filter((g) => g.locked)
    .reduce((sum, g) => sum + (g.weights[vertex] as number), 0);
  const unlocked = data.vertexGroups.filter((g) => !g.locked);
  const unlockedSum = unlocked.reduce((sum, g) => sum + (g.weights[vertex] as number), 0);
  const target = Math.max(0, 1 - lockedSum);
  if (unlockedSum <= 1e-9) return;
  for (const group of unlocked) {
    group.weights[vertex] = clamp(((group.weights[vertex] as number) / unlockedSum) * target, 0, 1);
  }
}

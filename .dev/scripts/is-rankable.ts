import { EXCLUDED } from './hotspot-rank';

export function isRankable(filePath: string): boolean {
  return /\.(ts|tsx)$/.test(filePath) && !EXCLUDED.test(filePath);
}

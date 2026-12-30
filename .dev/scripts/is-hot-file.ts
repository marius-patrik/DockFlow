import { HOT_PATTERNS } from './merge-forecast';

export function isHotFile(path: string): boolean {
  return HOT_PATTERNS.some((pattern) => pattern.test(path));
}

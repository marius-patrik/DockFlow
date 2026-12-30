import type { ShapeKind } from './types';

export function defaultNodeSize(
  shape: ShapeKind,
  label: string,
): { width: number; height: number } {
  if (shape === 'group') return { width: 360, height: 240 };
  if (shape === 'circle') return { width: 110, height: 110 };
  if (shape === 'actor') return { width: 90, height: 120 };
  const lines = label.split('\n');
  const longest = Math.max(...lines.map((line) => line.length), 4);
  const width = Math.min(280, Math.max(shape === 'diamond' ? 170 : 140, longest * 8 + 36));
  const height = Math.max(shape === 'diamond' ? 110 : 52, lines.length * 20 + 28);
  return { width, height };
}

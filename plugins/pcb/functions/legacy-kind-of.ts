import type { LegacyKind } from './project-lifecycle';

export function legacyKindOf(path: string): LegacyKind | null {
  const lower = path.toLowerCase();
  if (lower.endsWith('.pro')) return 'project';
  if (lower.endsWith('.sch')) return 'schematic';
  if (lower.endsWith('.brd')) return 'board';
  if (lower.endsWith('.lib')) return 'symbol-library';
  if (lower.endsWith('.mod')) return 'footprint-library';
  if (lower.endsWith('.dcm')) return 'doc';
  return null;
}

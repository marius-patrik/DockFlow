import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { FileNestingPattern } from './nest-explorer-entries';

function cleanPatterns(raw: Iterable<readonly [unknown, unknown]>): FileNestingPattern[] {
  const patterns: FileNestingPattern[] = [];
  for (const [parent, children] of raw) {
    if (typeof parent !== 'string' || !parent.trim()) continue;
    const list = (Array.isArray(children) ? children : [children])
      .filter((child): child is string => typeof child === 'string')
      .map((child) => child.trim())
      .filter(Boolean);
    if (list.length > 0) patterns.push({ parent: parent.trim(), children: list });
  }
  return patterns;
}

export function parseFileNestingPatterns(value: unknown): FileNestingPattern[] {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return cleanPatterns(Object.entries(value as Record<string, unknown>));
  }
  if (typeof value !== 'string' || !value.trim()) return [];
  const trimmed = value.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return cleanPatterns(Object.entries(parsed as Record<string, unknown>));
      }
    } catch (error) {
      ignoreCaughtError(
        'parse file nesting patterns',
        error,
        'a non-JSON nesting setting reads as no patterns',
      );
      return [];
    }
    return [];
  }
  return cleanPatterns(
    trimmed.split(';').map((segment) => {
      const sep = segment.search(/[=:]/);
      if (sep === -1) return ['', []] as const;
      return [segment.slice(0, sep), segment.slice(sep + 1).split(',')] as const;
    }),
  );
}

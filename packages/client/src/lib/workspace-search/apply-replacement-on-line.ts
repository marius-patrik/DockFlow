import { applyReplacement } from './apply-replacement';
import type { WorkspaceSearchOptions } from './search-options';

/**
 * Replace matches on one 1-based line only (Search view replace-single).
 * Every other line is byte-identical, line endings included: the file
 * is split keeping separators, so CRLF files stay CRLF. An out-of-range
 * line is a no-op with count 0, never an error.
 */
export function applyReplacementOnLine(
  content: string,
  line: number,
  query: string,
  replacement: string,
  options: WorkspaceSearchOptions,
): { content: string; count: number } {
  if (!Number.isInteger(line) || line < 1) return { content, count: 0 };
  const parts = content.split(/(\r\n|\n|\r)/);
  // Even indices are line bodies, odd indices the separators after them.
  const index = (line - 1) * 2;
  if (index >= parts.length) return { content, count: 0 };
  const replaced = applyReplacement(parts[index] ?? '', query, replacement, options);
  if (replaced.count === 0) return { content, count: 0 };
  parts[index] = replaced.content;
  return { content: parts.join(''), count: replaced.count };
}

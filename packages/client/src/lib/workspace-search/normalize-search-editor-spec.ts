import type { SearchEditorSpec } from './search-editor-spec';

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

/**
 * Trust boundary for search-editor specs arriving from Dockview params
 * or localStorage: junk becomes a blank editor, context lines clamp to
 * 0-10, strings cap at the server input limits.
 */
export function normalizeSearchEditorSpec(
  value: unknown,
  defaultContextLines = 1,
): SearchEditorSpec {
  const raw = (value ?? {}) as Record<string, unknown>;
  const context =
    typeof raw.contextLines === 'number' && Number.isFinite(raw.contextLines)
      ? raw.contextLines
      : defaultContextLines;
  return {
    query: text(raw.query, 200),
    caseSensitive: raw.caseSensitive === true,
    wholeWord: raw.wholeWord === true,
    regex: raw.regex === true,
    include: text(raw.include, 500),
    exclude: text(raw.exclude, 500),
    contextLines: Math.min(10, Math.max(0, Math.round(context))),
  };
}

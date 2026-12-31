import { buildSearchRegex } from '@dockflow/lib/workspace-search/build-search-regex';
import type { WorkspaceSearchOptions } from '@dockflow/lib/workspace-search/search-options';

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/** Split a preview line into plain/match segments for highlighting. */
export function highlightSegments(
  preview: string,
  query: string,
  options: WorkspaceSearchOptions,
): HighlightSegment[] {
  let regex: RegExp;
  try {
    regex = buildSearchRegex(query, options);
  } catch {
    return [{ text: preview, match: false }];
  }
  const segments: HighlightSegment[] = [];
  let last = 0;
  for (const match of preview.matchAll(regex)) {
    if (match.index === undefined || match[0].length === 0) continue;
    if (match.index > last) segments.push({ text: preview.slice(last, match.index), match: false });
    segments.push({ text: match[0], match: true });
    last = match.index + match[0].length;
    if (segments.length > 40) break;
  }
  if (last < preview.length) segments.push({ text: preview.slice(last), match: false });
  return segments.length > 0 ? segments : [{ text: preview, match: false }];
}

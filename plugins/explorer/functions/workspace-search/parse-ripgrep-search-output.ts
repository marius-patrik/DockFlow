import type { SearchContextLine, SearchMatchResult } from './search-options';

interface RipgrepEvent {
  type?: string | undefined;
  data?:
    | {
        path?: { text?: string | undefined };
        lines?: { text?: string | undefined };
        line_number?: number;
      }
    | undefined;
}

/**
 * Parse `rg --json` output (with `-C n` context events when requested)
 * into content matches. Context between two matches in one file serves
 * as the first match's after-context and the second's before-context,
 * exactly as ripgrep emits it once. `acceptPath` applies the caller's
 * env/internal guards; matches beyond `cap` set `truncated`.
 */
export function parseRipgrepSearchOutput(
  output: string,
  cap: number,
  contextLines: number,
  acceptPath: (path: string) => boolean,
): { results: SearchMatchResult[]; truncated: boolean } {
  const results: SearchMatchResult[] = [];
  const pendingContext = new Map<string, SearchContextLine[]>();
  const lastMatchByPath = new Map<string, SearchMatchResult>();
  let truncated = false;

  for (const rawLine of output.split('\n')) {
    if (!rawLine) continue;
    let event: RipgrepEvent;
    try {
      event = JSON.parse(rawLine) as RipgrepEvent;
    } catch {
      continue;
    }
    if (event.type !== 'match' && event.type !== 'context') continue;
    const path = event.data?.path?.text?.replace(/^\.\//, '');
    const line = event.data?.line_number;
    if (!path || typeof line !== 'number' || !acceptPath(path)) continue;
    const preview = (event.data?.lines?.text ?? '').trim().slice(0, 200);

    if (event.type === 'context') {
      if (contextLines <= 0) continue;
      const pending = pendingContext.get(path) ?? [];
      pending.push({ line, preview });
      pendingContext.set(path, pending.slice(-contextLines));
      const last = lastMatchByPath.get(path);
      if (last && last.line !== null && line > last.line && line <= last.line + contextLines) {
        last.contextAfter = [...(last.contextAfter ?? []), { line, preview }];
      }
      continue;
    }

    if (results.length >= cap) {
      truncated = true;
      break;
    }
    const before = (pendingContext.get(path) ?? []).filter(
      (entry) => entry.line < line && entry.line >= line - contextLines,
    );
    pendingContext.delete(path);
    const result: SearchMatchResult = {
      path,
      line,
      preview,
      ...(before.length > 0 ? { contextBefore: before } : {}),
    };
    results.push(result);
    lastMatchByPath.set(path, result);
  }
  return { results, truncated };
}

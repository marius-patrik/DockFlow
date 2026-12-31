import type { SearchContextLine, SearchMatchResult } from './search-options';

/**
 * Parse remote `rg -n -C n` / `grep -n -C n` content output: matches are
 * `path:line:text`, context lines are `path-line-text`, `--` separates
 * groups. Same attachment rules as the local ripgrep JSON parser.
 * `acceptPath` applies the caller's env guard.
 */
export function parseRemoteSearchOutput(
  output: string,
  cap: number,
  contextLines: number,
  acceptPath: (path: string) => boolean,
): SearchMatchResult[] {
  const results: SearchMatchResult[] = [];
  const pendingContext = new Map<string, SearchContextLine[]>();
  const lastMatchByPath = new Map<string, SearchMatchResult>();

  for (const rawLine of output.split('\n')) {
    if (results.length >= cap) break;
    if (!rawLine || rawLine === '--') continue;
    const match = /^\.?\/?(.+?):(\d+):(.*)$/.exec(rawLine);
    if (match && acceptPath(match[1] ?? '')) {
      const path = match[1] ?? '';
      const line = Number(match[2]);
      const before = (pendingContext.get(path) ?? []).filter(
        (entry) => entry.line < line && entry.line >= line - contextLines,
      );
      pendingContext.delete(path);
      const result: SearchMatchResult = {
        path,
        line,
        preview: (match[3] ?? '').trim().slice(0, 200),
        ...(before.length > 0 ? { contextBefore: before } : {}),
      };
      results.push(result);
      lastMatchByPath.set(path, result);
      continue;
    }
    if (contextLines <= 0) continue;
    const context = /^\.?\/?(.+?)-(\d+)-(.*)$/.exec(rawLine);
    if (!context || !acceptPath(context[1] ?? '')) continue;
    const path = context[1] ?? '';
    const line = Number(context[2]);
    const preview = (context[3] ?? '').trim().slice(0, 200);
    const pending = pendingContext.get(path) ?? [];
    pending.push({ line, preview });
    pendingContext.set(path, pending.slice(-contextLines));
    const last = lastMatchByPath.get(path);
    if (last && last.line !== null && line > last.line && line <= last.line + contextLines) {
      last.contextAfter = [...(last.contextAfter ?? []), { line, preview }];
    }
  }
  return results;
}

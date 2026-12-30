import { parseGlobList } from '@dockflow/plugin-explorer/functions/workspace-search/parse-glob-list';
import { parseRipgrepSearchOutput } from '@dockflow/plugin-explorer/functions/workspace-search/parse-ripgrep-search-output';
import type {
  SearchMatchResult,
  WorkspaceSearchOptions,
} from '@dockflow/plugin-explorer/functions/workspace-search/search-options';
import { isEnvFile, isInternalWorkspacePath } from '../workspace-path';
import { FILENAME_CAP, SEARCH_CAP } from './files-constants';
import { ripgrepExclusions } from './ripgrep-exclusions';
import { ripgrepOptionArgs } from './ripgrep-option-args';
import { runRipgrep } from './run-ripgrep';

export async function searchFiles(
  query: string,
  root: string,
  options: WorkspaceSearchOptions = {},
): Promise<{ results: SearchMatchResult[]; truncated: boolean }> {
  const cap = options.maxResults ?? SEARCH_CAP;
  const results: SearchMatchResult[] = [];
  const needle = options.caseSensitive ? query : query.toLowerCase();
  let truncated = false;

  // Filename matches first (plain substring; content options apply below).
  const fileList = await runRipgrep(
    [
      '--files',
      '--hidden',
      ...(options.useIgnoreFiles === false ? ['--no-ignore'] : []),
      options.followSymlinks ? '--follow' : '--no-follow',
      ...parseGlobList(options.include).flatMap((glob) => ['-g', glob]),
      ...parseGlobList(options.exclude).flatMap((glob) => ['-g', `!${glob}`]),
      ...ripgrepExclusions(root),
    ],
    root,
  );
  for (const file of fileList.split('\n')) {
    if (results.length >= Math.min(FILENAME_CAP, cap)) break;
    if (!file || isEnvFile(file) || isInternalWorkspacePath(file, root)) continue;
    const haystack = options.caseSensitive ? file : file.toLowerCase();
    if (haystack.includes(needle)) {
      results.push({ path: file, line: null, preview: file });
    }
  }

  // Then content matches, filling up to the cap. Context lines (search
  // editor) ride ripgrep's JSON context events, attached by the pure
  // parser; the same env/internal guards apply to context paths.
  if (results.length < cap) {
    const contextLines = Math.min(10, Math.max(0, Math.round(options.contextLines ?? 0)));
    const output = await runRipgrep(
      [
        '--json',
        '--hidden',
        ...ripgrepOptionArgs(options),
        ...(contextLines > 0 ? ['-C', String(contextLines)] : []),
        '--max-count',
        '20',
        '--max-filesize',
        '1M',
        ...ripgrepExclusions(root),
        '-e',
        query,
        '--',
        '.',
      ],
      root,
    );
    const parsed = parseRipgrepSearchOutput(
      output,
      cap - results.length,
      contextLines,
      (filePath) => !isEnvFile(filePath) && !isInternalWorkspacePath(filePath, root),
    );
    results.push(...parsed.results);
    truncated = parsed.truncated;
  }

  return { results, truncated };
}

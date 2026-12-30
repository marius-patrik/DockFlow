import { parseGlobList } from '@dockflow/plugin-explorer/functions/workspace-search/parse-glob-list';
import type { WorkspaceSearchOptions } from '@dockflow/plugin-explorer/functions/workspace-search/search-options';

export function ripgrepOptionArgs(options: WorkspaceSearchOptions): string[] {
  return [
    ...(options.regex ? [] : ['--fixed-strings']),
    options.caseSensitive ? '--case-sensitive' : '--ignore-case',
    ...(options.wholeWord ? ['--word-regexp'] : []),
    ...(options.useIgnoreFiles === false ? ['--no-ignore'] : []),
    options.followSymlinks ? '--follow' : '--no-follow',
    ...parseGlobList(options.include).flatMap((glob) => ['-g', glob]),
    ...parseGlobList(options.exclude).flatMap((glob) => ['-g', `!${glob}`]),
  ];
}

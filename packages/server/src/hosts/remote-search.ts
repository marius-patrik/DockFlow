import type { HostInfo } from '@dockflow/client/lib/host-types';
import type { WorkspaceSearchOptions } from '@dockflow/lib/workspace-search/search-options';
import { parseGlobList } from '@dockflow/plugin-explorer/functions/workspace-search/parse-glob-list';
import { parseRemoteSearchOutput } from '@dockflow/plugin-explorer/functions/workspace-search/parse-remote-search-output';
import { isEnvFile } from '../is-env-file';
import { remoteExec } from './remote-exec';
import type { RemoteSearchResult } from './remote-files';
import { remotePathExpr } from './remote-path-expr';
import { shellQuote } from './shell-quote';

export async function remoteSearch(
  host: HostInfo,
  query: string,
  options: WorkspaceSearchOptions = {},
): Promise<RemoteSearchResult[]> {
  const root = remotePathExpr(host, '');
  const q = shellQuote(query);
  const cap = Math.min(Math.max(options.maxResults ?? 50, 1), 2000);
  const globs = [
    ...parseGlobList(options.include).map((glob) => `-g ${shellQuote(glob)}`),
    ...parseGlobList(options.exclude).map((glob) => `-g ${shellQuote(`!${glob}`)}`),
  ].join(' ');
  const rgFlags = [
    options.regex ? '' : '--fixed-strings',
    options.caseSensitive ? '--case-sensitive' : '--ignore-case',
    options.wholeWord ? '--word-regexp' : '',
    options.useIgnoreFiles === false ? '--no-ignore' : '',
    options.followSymlinks ? '--follow' : '--no-follow',
  ]
    .filter(Boolean)
    .join(' ');
  const grepFlags = [
    options.regex ? '-E' : '-F',
    options.caseSensitive ? '' : '-i',
    options.wholeWord ? '-w' : '',
  ]
    .filter(Boolean)
    .join('');
  const contextLines = Math.min(10, Math.max(0, Math.round(options.contextLines ?? 0)));
  const contextFlag = contextLines > 0 ? ` -C ${contextLines}` : '';
  // Context multiplies output lines per match; scale the head cap so
  // matches are not crowded out by their own context.
  const lineCap = cap * (2 * contextLines + 1) + cap;
  const script =
    `cd ${root} || exit 1; if command -v rg >/dev/null 2>&1; then ` +
    `rg --files --hidden -g '!node_modules' -g '!.git' -g '!dist' -g '!.env' -g '!.env.*' ${globs} 2>/dev/null | head -2000; echo __CONTENT__; ` +
    `rg --hidden ${rgFlags}${contextFlag} --max-count 20 --max-filesize 1M -g '!node_modules' -g '!.git' -g '!dist' -g '!.env' -g '!.env.*' ${globs} -n -e ${q} -- . 2>/dev/null | head -${lineCap}; ` +
    `else find . -type f -not -path '*/node_modules/*' -not -path '*/.git/*' -not -path '*/dist/*' -not -name '.env*' 2>/dev/null | sed 's|^\\./||' | head -2000; echo __CONTENT__; ` +
    `grep -RIn${grepFlags}${contextFlag} --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist --exclude='.env*' -e ${q} . 2>/dev/null | head -${lineCap}; fi; true`;
  const out = await remoteExec(host, script);
  const [filesPart, contentPart = ''] = out.split('__CONTENT__\n');
  const results: RemoteSearchResult[] = [];
  const needle = query.toLowerCase();
  for (const file of filesPart!.split('\n')) {
    if (results.length >= 20) break;
    const clean = file.replace(/^\.\//, '').trim();
    if (clean && !isEnvFile(clean) && clean.toLowerCase().includes(needle))
      results.push({ path: clean, line: null, preview: clean });
  }
  results.push(
    ...parseRemoteSearchOutput(
      contentPart,
      cap - results.length,
      contextLines,
      (path) => !isEnvFile(path),
    ),
  );
  return results;
}

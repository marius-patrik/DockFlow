import type { HostInfo } from '@dockflow/client/lib/host-types';
import { parseGlobList } from '@dockflow/plugin-explorer/functions/workspace-search/parse-glob-list';
import { parseRemoteSearchOutput } from '@dockflow/plugin-explorer/functions/workspace-search/parse-remote-search-output';
import { type SearchMatchResult, type WorkspaceSearchOptions } from '@dockflow/plugin-explorer/functions/workspace-search/search-options';
import { TRPCError } from '@trpc/server';
import { type FileEncoding } from '../file-encoding';
import { isEnvFile } from '../workspace-path';
import { remoteExec, remoteGuard, remotePathExpr, validateRemoteRel } from './remote-workspace';
import { decodeFileBuffer } from '../decode-file-buffer';
import { detectFileEncoding } from '../detect-file-encoding';
import { encodeFileContent } from '../encode-file-content';
import { shellQuote } from './shell-quote';

export const IGNORED = new Set(['node_modules', '.git', '.postgres-data', 'dist']);
export const MAX_READ = 1024 * 1024;

export async function remoteList(host: HostInfo, inputPath: string) {
  const rel = validateRemoteRel(inputPath);
  const dir = remotePathExpr(host, rel);
  const out = await remoteExec(
    host,
    `${remoteGuard(host, rel)}; cd ${dir} || exit 1; for f in .* *; do ` +
      `[ "$f" = . ] || [ "$f" = .. ] && continue; [ -e "$f" ] || [ -L "$f" ] || continue; ` +
      `if [ -d "$f" ]; then t=directory; else t=file; fi; ` +
      `s=$(stat -c %s -- "$f" 2>/dev/null || stat -f %z "$f" 2>/dev/null || echo 0); ` +
      `m=$(stat -c %Y -- "$f" 2>/dev/null || stat -f %m "$f" 2>/dev/null || echo 0); ` +
      `if [ -L "$f" ]; then l=1; else l=0; fi; ` +
      `printf '%s\\t%s\\t%s\\t%s\\t%s\\0' "$t" "$s" "$m" "$l" "$f"; done`,
  );
  const entries = out
    .split('\0')
    .filter(Boolean)
    .map((record) => {
      const [type, size, mtime, link, ...rest] = record.split('\t');
      const name = rest.join('\t');
      return {
        name,
        path: rel ? `${rel}/${name}` : name,
        type: type === 'directory' ? ('directory' as const) : ('file' as const),
        size: type === 'directory' ? 0 : Number(size) || 0,
        symlink: link === '1',
        modifiedAt: new Date((Number(mtime) || 0) * 1000).toISOString(),
      };
    })
    .filter((e) => !IGNORED.has(e.name) && !e.name.startsWith('.venv') && !isEnvFile(e.name));
  entries.sort((a, b) =>
    a.type !== b.type ? (a.type === 'directory' ? -1 : 1) : a.name.localeCompare(b.name),
  );
  return { path: rel, entries };
}

export async function remoteRead(host: HostInfo, inputPath: string, requested?: FileEncoding) {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Is a directory: .' });
  const file = remotePathExpr(host, rel);
  const out = await remoteExec(
    host,
    `${remoteGuard(host, rel)}; [ -f ${file} ] || { echo "Not found: ${rel}" >&2; exit 1; }; ` +
      `s=$(stat -c %s -- ${file} 2>/dev/null || stat -f %z ${file}); ` +
      `[ "$s" -gt ${MAX_READ} ] && { echo "File is larger than 1 MB: ${rel}" >&2; exit 1; }; ` +
      `base64 < ${file}`,
  );
  const buffer = Buffer.from(out.replaceAll(/\s/g, ''), 'base64');
  const encoding = requested ?? detectFileEncoding(buffer);
  const content = decodeFileBuffer(buffer, encoding);
  if (content.slice(0, 8192).includes('\0'))
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Binary file: ${rel}` });
  return { path: rel, content, encoding };
}

async function remoteWriteBytes(host: HostInfo, rel: string, base64: string, exclusive: boolean) {
  const file = remotePathExpr(host, rel);
  await remoteExec(
    host,
    `${remoteGuard(host, rel)}; mkdir -p "$(dirname ${file})" || exit 1; ` +
      (exclusive ? `[ -e ${file} ] && { echo "Already exists: ${rel}" >&2; exit 1; }; ` : '') +
      `base64 -d > ${file} 2>/dev/null || base64 -D > ${file}`,
    { stdin: base64 },
  );
}

export async function remoteWrite(
  host: HostInfo,
  inputPath: string,
  content: string,
  encoding: FileEncoding = 'utf8',
) {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'FORBIDDEN', message: 'Cannot write the root' });
  let bytes: Buffer;
  try {
    bytes = encodeFileContent(content, encoding);
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'Encoding failed',
    });
  }
  await remoteWriteBytes(host, rel, bytes.toString('base64'), false);
  return { path: rel, bytes: bytes.length };
}

export async function remoteCreate(host: HostInfo, inputPath: string, type: 'file' | 'directory') {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'FORBIDDEN', message: 'Cannot create the root' });
  const target = remotePathExpr(host, rel);
  await remoteExec(
    host,
    `${remoteGuard(host, rel)}; [ -e ${target} ] && { echo "Already exists: ${rel}" >&2; exit 1; }; ` +
      (type === 'directory'
        ? `mkdir -p "$(dirname ${target})" && mkdir ${target}`
        : `mkdir -p "$(dirname ${target})" && : > ${target}`),
  );
  return { path: rel };
}

export async function remoteRename(host: HostInfo, fromInput: string, toInput: string) {
  const from = validateRemoteRel(fromInput);
  const to = validateRemoteRel(toInput);
  if (!from || !to) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot rename the root' });
  await remoteExec(
    host,
    `${remoteGuard(host, from)}; [ -e ${remotePathExpr(host, from)} ] || { echo "Not found: ${from}" >&2; exit 1; }; ` +
      `[ -e ${remotePathExpr(host, to)} ] && { echo "Already exists: ${to}" >&2; exit 1; }; ` +
      `mkdir -p "$(dirname ${remotePathExpr(host, to)})" && mv ${remotePathExpr(host, from)} ${remotePathExpr(host, to)}`,
  );
  return { path: to };
}

export async function remoteDelete(host: HostInfo, inputPath: string) {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot delete the root' });
  await remoteExec(
    host,
    `${remoteGuard(host, rel)}; [ -e ${remotePathExpr(host, rel)} ] || { echo "Not found: ${rel}" >&2; exit 1; }; rm -rf ${remotePathExpr(host, rel)}`,
  );
  return { path: rel };
}

export async function remoteCopy(host: HostInfo, fromInput: string, toInput: string) {
  const from = validateRemoteRel(fromInput);
  const to = validateRemoteRel(toInput);
  if (!from || !to) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot copy the root' });
  await remoteExec(
    host,
    `${remoteGuard(host, from)}; [ -e ${remotePathExpr(host, from)} ] || { echo "Not found: ${from}" >&2; exit 1; }; ` +
      `[ -e ${remotePathExpr(host, to)} ] && { echo "Already exists: ${to}" >&2; exit 1; }; ` +
      `mkdir -p "$(dirname ${remotePathExpr(host, to)})" && cp -R ${remotePathExpr(host, from)} ${remotePathExpr(host, to)} && ` +
      `find ${remotePathExpr(host, to)} \\( -name '.env' -o -name '.env.*' ! -name '.env.example' -o -name '.git' -o -name '.postgres-data' \\) -exec rm -rf {} + 2>/dev/null; true`,
  );
  return { path: to };
}

export async function remoteUpload(
  host: HostInfo,
  inputPath: string,
  base64: string,
  bytes: number,
) {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'FORBIDDEN', message: 'Cannot upload to the root' });
  await remoteWriteBytes(host, rel, base64, true);
  return { path: rel, bytes };
}

export type RemoteSearchResult = SearchMatchResult;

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
  for (const file of (filesPart ?? '').split('\n')) {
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

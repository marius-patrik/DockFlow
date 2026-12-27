import type { HostInfo } from '../../lib/host-types';
import { remoteRead } from '../hosts/remote-files';
import { remoteExec, remoteGuard, remotePathExpr } from '../hosts/remote-workspace';
import { shellQuote } from '../hosts/ssh-args';

/**
 * Closed-file operations for the applyEdit broker on an SSH host
 * (docs/plans/lsp.md slice 4). Same guards as Explorer remote files:
 * root-relative POSIX paths, .env/internal refusal, final-symlink
 * refusal, containment. Content moves base64 over stdin.
 */
export async function remoteReadDocument(host: HostInfo, relPath: string): Promise<string> {
  return (await remoteRead(host, relPath)).content;
}

export async function remoteWriteDocument(
  host: HostInfo,
  relPath: string,
  text: string,
): Promise<void> {
  const file = remotePathExpr(host, relPath);
  await remoteExec(
    host,
    `${remoteGuard(host, relPath)}; mkdir -p "$(dirname ${file})" && ` +
      `{ base64 -d > ${file} 2>/dev/null || base64 -D > ${file}; }`,
    { stdin: Buffer.from(text, 'utf8').toString('base64') },
  );
}

export async function remoteDocumentExists(host: HostInfo, relPath: string): Promise<boolean> {
  const out = await remoteExec(
    host,
    `[ -e ${remotePathExpr(host, relPath)} ] && echo yes || echo no`,
  );
  return out.trim() === 'yes';
}

export async function remoteCreateDocument(
  host: HostInfo,
  relPath: string,
  overwrite: boolean,
  ignoreIfExists: boolean,
): Promise<'created' | 'exists'> {
  const file = remotePathExpr(host, relPath);
  const out = await remoteExec(
    host,
    `${remoteGuard(host, relPath)}; if [ -e ${file} ]; then echo exists; ` +
      `${overwrite ? `: > ${file}; echo created;` : ''} ` +
      `else mkdir -p "$(dirname ${file})" && : > ${file} && echo created; fi`,
  );
  if (out.includes('created')) return 'created';
  if (ignoreIfExists) return 'exists';
  return 'exists';
}

export async function remoteRenameDocument(
  host: HostInfo,
  fromRel: string,
  toRel: string,
  overwrite: boolean,
  ignoreIfExists: boolean,
): Promise<'renamed' | 'exists'> {
  const from = remotePathExpr(host, fromRel);
  const to = remotePathExpr(host, toRel);
  const out = await remoteExec(
    host,
    `${remoteGuard(host, fromRel)}; ${remoteGuard(host, toRel)}; ` +
      `if [ -e ${to} ] && [ ${overwrite ? '1' : '0'} = 0 ]; then echo exists; ` +
      `else mkdir -p "$(dirname ${to})" && mv -f ${from} ${to} && echo renamed; fi`,
  );
  if (out.includes('renamed')) return 'renamed';
  void ignoreIfExists;
  return 'exists';
}

export async function remoteDeleteDocument(
  host: HostInfo,
  relPath: string,
  recursive: boolean,
  ignoreIfNotExists: boolean,
): Promise<void> {
  const file = remotePathExpr(host, relPath);
  await remoteExec(
    host,
    `${remoteGuard(host, relPath)}; ` +
      `[ -e ${file} ] || { ${ignoreIfNotExists ? 'exit 0' : `echo ${shellQuote(`Not found: ${relPath}`)} >&2; exit 1`}; }; ` +
      `rm ${recursive ? '-rf' : '-f'} ${file}`,
  );
}

/** mtimes (epoch seconds) for watched-file polling; missing = null. */
export async function remoteDocumentMtimes(
  host: HostInfo,
  relPaths: string[],
): Promise<Map<string, number | null>> {
  const result = new Map<string, number | null>();
  if (relPaths.length === 0) return result;
  const parts = relPaths.map((rel) => {
    const file = remotePathExpr(host, rel);
    return (
      `printf '%s\\t' ${shellQuote(rel)}; ` +
      `stat -c %Y ${file} 2>/dev/null || stat -f %m ${file} 2>/dev/null || echo missing`
    );
  });
  const out = await remoteExec(host, parts.join('; '), { timeoutMs: 20_000 });
  for (const line of out.split('\n')) {
    const [rel, value] = line.split('\t');
    if (rel) result.set(rel, value && value !== 'missing' ? Number(value) : null);
  }
  return result;
}

import { isEnvFile } from '../is-env-file';
import { isInternalWorkspacePath } from '../is-internal-workspace-path';
import type { AcpSession } from './acp-types';

/** Agent path (absolute remote or root-relative) → guarded root-relative. */
export function remoteRel(session: AcpSession, input: string): string {
  if (!input || input.includes('\0')) throw new Error('Invalid path');
  const rel = input.startsWith(session.root + '/')
    ? input.slice(session.root.length + 1)
    : input === session.root
      ? ''
      : input.startsWith('/')
        ? (() => {
            throw new Error(`Path escapes the project root: ${input}`);
          })()
        : input;
  if (isEnvFile(rel) || isInternalWorkspacePath(rel)) {
    throw new Error('Environment/internal files are not accessible to agents');
  }
  return rel;
}

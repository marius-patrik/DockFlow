import path from 'node:path';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { isEnvFile } from '../is-env-file';
import { isInternalWorkspacePath } from '../is-internal-workspace-path';
import { ROOT } from './acp-constants';

// ---------------------------------------------------------------------------
// Path safety for fs/* and terminal cwd — shared workspace-path guard,
// adapted to ACP's absolute paths. Project root only; .env* (except
// .env.example) and app-internal directories (data/ incl. GitHub tokens,
// .git/, .postgres-data/) refused read and write, including via symlink.
// ---------------------------------------------------------------------------

export async function resolveAgentPath(input: string, _write: boolean): Promise<string> {
  if (!input || input.includes('\0')) throw new Error('Invalid path');
  const abs = path.isAbsolute(input) ? path.resolve(input) : path.resolve(ROOT, input);
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) {
    throw new Error(`Path escapes the project root: ${input}`);
  }
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');
  if (isEnvFile(rel)) throw new Error('Environment files are not accessible to agents');
  if (isInternalWorkspacePath(rel)) {
    throw new Error('App-internal directories are not accessible to agents');
  }
  // Shared guard: symlink-resolved target must stay in the root and must
  // not be an env file or internal directory (notes.txt -> .env and
  // link -> data/gh/... are both refused).
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
  return abs;
}

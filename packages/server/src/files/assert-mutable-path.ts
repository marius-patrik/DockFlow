import { TRPCError } from '@trpc/server';
import { isEnvFile } from '../is-env-file';
import { isInternalWorkspacePath } from '../is-internal-workspace-path';

/**
 *  * Mutations never touch the project root, env files, or app-internal
 * directories (`data/` incl. the gh hosts.yml tokens, `.git/`,
 * `.postgres-data/`). resolveWorkspacePath already refuses the latter
 * two; this is the explicit mutation-side guard.
 */
export function assertMutablePath(rel: string, root: string): void {
  if (!rel || isEnvFile(rel) || isInternalWorkspacePath(rel, root)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'This path is not mutable through the file explorer',
    });
  }
}

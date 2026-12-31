import { isEnvFile } from '../is-env-file';
import { isInternalWorkspacePath } from '../is-internal-workspace-path';
import { workspaceRoot } from './workspace-root';

/**
 * Drop env-file sections from a unified diff. `git.diff` without a path
 * must never leak `.env*` contents (audit 2026-12-27, security #2);
 * `.env.example` stays visible. Section paths come from the
 * `diff --git a/<path> b/<path>` header (quoted when special chars).
 */
export function filterEnvFileDiffSections(diff: string, root: string = workspaceRoot): string {
  if (!diff.includes('diff --git ')) return diff;
  const sections = diff.split(/(?=^diff --git )/m);
  return sections
    .filter((section) => {
      const header = /^diff --git (?:"a\/(.+?)"|a\/(\S+)) (?:"b\/(.+?)"|b\/(\S+))/m.exec(section);
      if (!header) return true;
      const paths = [header[1] ?? header[2], header[3] ?? header[4]].filter(
        (value): value is string => Boolean(value),
      );
      return !paths.some(
        (filePath) => isEnvFile(filePath) || isInternalWorkspacePath(filePath, root),
      );
    })
    .join('');
}

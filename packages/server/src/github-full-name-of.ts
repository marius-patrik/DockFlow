import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/** GitHub `owner/repo` from a repo's origin remote, when it is GitHub. */
export async function githubFullNameOf(root: string): Promise<string | null> {
  try {
    const config = await readFile(path.join(root, '.git', 'config'), 'utf8');
    const match =
      /url\s*=\s*(?:https?:\/\/[^/@\s]+@|https?:\/\/|git@|ssh:\/\/git@)github\.com[/:]([A-Za-z0-9-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\s*$/m.exec(
        config,
      );
    return match?.[1] ?? null;
  } catch (error) {
    ignoreCaughtError(
      'github full name of in active repo',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  }
}

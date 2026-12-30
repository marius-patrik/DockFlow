import { readFile, stat } from 'node:fs/promises';
import { capContextItems } from '@dockflow/client/lib/cap-context-items';
import type { ContextItem } from '@dockflow/client/lib/context-bus-core';
import { isSensitiveContextItem } from '@dockflow/client/lib/is-sensitive-context-item';
import { renderContextItems } from '@dockflow/client/lib/render-context-items';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { activeRepoRoot } from '../active-repo-root';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { languageForContextFile } from './language-for-context-file';

/** Hydrate empty-body file @mentions from the workspace; enforce rules. */
export async function prepareContextItems(
  userId: string,
  items: ContextItem[],
): Promise<{ items: ContextItem[]; rendered: string }> {
  const root = await activeRepoRoot(userId);
  const prepared: ContextItem[] = [];
  for (const item of items) {
    if (isSensitiveContextItem(item)) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: `sensitive-source: ${item.label} cannot be sent as context`,
      });
    }
    if (item.kind === 'file' && !item.body && item.ref?.path) {
      const { abs, rel } = resolveWorkspacePath(item.ref.path, root);
      await assertWorkspacePathAllowed(abs, { root });
      const info = await stat(abs).catch((error: unknown) => {
        ignoreCaughtError(
          'prepare context items',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      if (!info?.isFile()) {
        throw new TRPCError({ code: 'NOT_FOUND', message: `File not found: ${rel}` });
      }
      const body = await readFile(abs, 'utf8');
      prepared.push({ ...item, body, language: item.language ?? languageForContextFile(rel) });
    } else {
      prepared.push(item);
    }
  }
  const capped = capContextItems(prepared);
  return { items: capped, rendered: renderContextItems(capped) };
}

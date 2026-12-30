import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { capContextItems } from '@dockflow/client/lib/cap-context-items';
import type { ContextItem } from '@dockflow/client/lib/context-bus-core';
import { makeContextItem } from '@dockflow/client/lib/make-context-item';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { z } from 'zod';
import { activeRepoRoot } from '../active-repo-root';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { filterEnvFileDiffSections, gitForUser, runGit } from '../git';
import { hostProcedure } from '../procedure';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { languageForContextFile } from './language-for-context-file';
import { prepareContextItems } from './prepare-context-items';

/** Server-owned capture: diff / file / folder tree. */
export const captureContextProcedure = hostProcedure
  .input(
    z.object({
      kind: z.enum(['diff', 'file', 'folder', 'branch-diff']),
      base: z.string().trim().min(1).max(255).optional(),
      path: z.string().max(1000).optional(),
      staged: z.boolean().optional(),
    }),
  )
  .mutation(async ({ ctx, input }): Promise<{ items: ContextItem[] }> => {
    const userId = ctx.session.user.id;
    if (input.kind === 'diff' || input.kind === 'branch-diff') {
      const { git, root } = await gitForUser(userId);
      const args: string[] = [];
      if (input.kind === 'branch-diff') {
        const base = (input.base ?? 'main').replace(/[^A-Za-z0-9._/-]/g, '');
        args.push(`${base}...HEAD`);
      } else {
        if (input.staged) args.push('--cached');
        if (input.path) args.push('--', input.path);
      }
      const diff = filterEnvFileDiffSections(await runGit(() => git.diff(args)), root);
      const files = (diff.match(/^diff --git /gm) ?? []).length;
      return {
        items: capContextItems([
          makeContextItem({
            kind: 'diff',
            label:
              input.kind === 'branch-diff'
                ? `branch diff vs ${input.base ?? 'main'}: ${files} file${files === 1 ? '' : 's'}`
                : input.path
                  ? `diff: ${input.path}`
                  : `diff: ${files} file${files === 1 ? '' : 's'}${input.staged ? ' (staged)' : ''}`,
            source: { panelId: 'git', targetType: 'git-change' },
            ref: input.path ? { path: input.path } : undefined,
            body: diff || '(no changes)',
            language: 'diff',
          }),
        ]),
      };
    }
    const root = await activeRepoRoot(userId);
    const rel = input.path ?? '';
    const { abs } = resolveWorkspacePath(rel || '.', root);
    await assertWorkspacePathAllowed(abs, { root });
    if (input.kind === 'file') {
      const item = makeContextItem({
        kind: 'file',
        label: path.basename(rel),
        source: { panelId: 'files', targetType: 'file' },
        ref: { path: rel },
        body: '',
        language: languageForContextFile(rel),
      });
      const prepared = await prepareContextItems(userId, [item]);
      return { items: prepared.items };
    }
    const entries = await readdir(abs, { withFileTypes: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'capture procedure',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return [];
    });
    const listing = entries
      .filter((entry) => entry.name !== 'node_modules' && entry.name !== '.git')
      .slice(0, 500)
      .map(
        (entry) => `${entry.isDirectory() ? 'dir ' : 'file'} ${rel ? `${rel}/` : ''}${entry.name}`,
      )
      .join('\n');
    return {
      items: capContextItems([
        makeContextItem({
          kind: 'file',
          label: `folder: ${rel || '.'} (${entries.length} entries)`,
          source: { panelId: 'files', targetType: 'folder' },
          ref: { path: rel },
          body: listing,
        }),
      ]),
    };
  });

import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { z } from 'zod';
import { activeRepoRoot } from '../active-repo-root';
import { protectedProcedure } from '../procedure';

/** @mention file search (path substring over a bounded walk). */
export const mentionsContextProcedure = protectedProcedure
  .input(z.object({ query: z.string().max(200) }))
  .query(async ({ ctx, input }) => {
    const root = await activeRepoRoot(ctx.session.user.id);
    const query = input.query.toLowerCase();
    const results: string[] = [];
    const walk = async (dir: string, rel: string, depth: number): Promise<void> => {
      if (depth > 6 || results.length >= 30) return;
      const entries = await readdir(dir, { withFileTypes: true }).catch((error: unknown) => {
        ignoreCaughtError(
          'walk in mentions procedure',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return [];
      });
      for (const entry of entries) {
        if (results.length >= 30) return;
        if (['node_modules', '.git', 'dist', 'data', '.postgres-data'].includes(entry.name)) {
          continue;
        }
        const childRel = rel ? `${rel}/${entry.name}` : entry.name;
        if (entry.isDirectory()) await walk(path.join(dir, entry.name), childRel, depth + 1);
        else if (!query || childRel.toLowerCase().includes(query)) results.push(childRel);
      }
    };
    await walk(root, '', 0);
    return { files: results };
  });

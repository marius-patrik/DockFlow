import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { jsonObjectInput } from './bounded-json';
import { protectedProcedure, t } from './procedure';

/**
 * User profile folders on disk: data/profiles/<userId>/<profileId>/
 * {profile,layout,color,ui-icons,file-icons,context-menu}.json — the same folder
 * shape as the built-ins in repo profiles/. The settings record
 * (Postgres, per account) is the sync source of truth; `sync` mirrors
 * it to folders so profiles are real files the user can inspect/copy,
 * and `list` reads folders back (e.g. dropped in by hand).
 */
const ROOT = process.cwd();
const LAYER_FILES = [
  'layout.json',
  'color.json',
  'ui-icons.json',
  'file-icons.json',
  'context-menu.json',
] as const;
const MAX_PROFILE_BYTES = 512 * 1024;

function userDir(userId: string): string {
  const sanitised = userId.replace(/[^A-Za-z0-9_-]/g, '_');
  const suffix =
    sanitised === userId ? '' : `-${createHash('sha256').update(userId).digest('hex').slice(0, 8)}`;
  const base = path.join(ROOT, 'data', 'profiles');
  const dir = path.join(base, `${sanitised || 'user'}${suffix}`);
  if (!dir.startsWith(base + path.sep)) throw new Error('Invalid user id');
  return dir;
}

const profileInput = z.object({
  manifest: z.object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-_]*$/i),
    label: z.string().max(120),
    description: z.string().max(500).optional(),
    stack: z.array(z.enum(['layout', 'color', 'ui-icons', 'file-icons', 'context-menu'])).max(5),
  }),
  layers: z.record(
    z.enum(['layout', 'color', 'ui-icons', 'file-icons', 'context-menu']),
    jsonObjectInput,
  ),
});

async function writeProfileFolder(
  base: string,
  profile: z.infer<typeof profileInput>,
): Promise<void> {
  const dir = path.join(base, profile.manifest.id);
  if (!dir.startsWith(base + path.sep)) throw new Error('Invalid profile id');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(path.join(dir, 'profile.json'), `${JSON.stringify(profile.manifest, null, 2)}\n`);
  for (const file of LAYER_FILES) {
    const kind = file.replace('.json', '');
    const doc = profile.layers[kind];
    if (doc && typeof doc === 'object') {
      await writeFile(path.join(dir, file), `${JSON.stringify(doc, null, 2)}\n`);
    } else {
      await rm(path.join(dir, file), { force: true });
    }
  }
}

export const profilesRouter = t.router({
  /** Mirror the account's user profiles to data/profiles/<userId>/. */
  sync: protectedProcedure
    .input(z.object({ profiles: z.array(profileInput).max(64) }))
    .mutation(async ({ ctx, input }) => {
      if (Buffer.byteLength(JSON.stringify(input.profiles), 'utf8') > MAX_PROFILE_BYTES) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Profiles exceed 512 KB' });
      }
      const base = userDir(ctx.session.user.id);
      await mkdir(path.dirname(base), { recursive: true, mode: 0o700 });
      await writeFile(path.join(path.dirname(base), '.gitignore'), '*\n', { flag: 'wx' }).catch(
        () => {},
      );
      await mkdir(base, { recursive: true, mode: 0o700 });
      const keep = new Set(input.profiles.map((profile) => profile.manifest.id));
      for (const entry of await readdir(base).catch(() => [])) {
        if (!keep.has(entry)) await rm(path.join(base, entry), { recursive: true, force: true });
      }
      for (const profile of input.profiles) await writeProfileFolder(base, profile);
      return { synced: input.profiles.length };
    }),
  /** Read profile folders from disk (hand-dropped folders included). */
  list: protectedProcedure.query(async ({ ctx }) => {
    const base = userDir(ctx.session.user.id);
    const profiles: unknown[] = [];
    for (const entry of await readdir(base).catch(() => [])) {
      try {
        const manifest = JSON.parse(await readFile(path.join(base, entry, 'profile.json'), 'utf8'));
        const layers: Record<string, unknown> = {};
        for (const file of LAYER_FILES) {
          try {
            layers[file.replace('.json', '')] = JSON.parse(
              await readFile(path.join(base, entry, file), 'utf8'),
            );
          } catch {
            // missing layer file is fine
          }
        }
        profiles.push({ manifest, layers });
      } catch {
        // not a profile folder; skip
      }
    }
    return { profiles };
  }),
});

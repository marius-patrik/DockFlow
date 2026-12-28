import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { parseYaml } from '@/lib/parse-yaml';
import { stringifyYaml } from '@/lib/stringify-yaml';
import { jsonObjectInput } from './bounded-json';
import { protectedProcedure, t } from './procedure';

/**
 * User profile folders on disk: data/profiles/<userId>/<profileId>/
 * {profile,layout,color,ui-icons,file-icons,context-menu,keybindings,video}.yaml — the same folder
 * shape as the built-ins in repo profiles/. The settings record
 * (Postgres, per account) is the sync source of truth; `sync` mirrors
 * it to folders so profiles are real files the user can inspect/copy,
 * and `list` reads folders back (e.g. dropped in by hand).
 */
const ROOT = process.cwd();
const LAYER_KINDS = [
  'layout',
  'color',
  'ui-icons',
  'file-icons',
  'context-menu',
  'keybindings',
  'video',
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
    extends: z
      .string()
      .regex(/^[a-z0-9][a-z0-9-_]*$/i)
      .optional(),
    stack: z.array(z.enum(LAYER_KINDS)).max(7),
  }),
  layers: z.record(z.enum(LAYER_KINDS), jsonObjectInput),
});

async function writeProfileFolder(
  base: string,
  profile: z.infer<typeof profileInput>,
): Promise<void> {
  const dir = path.join(base, profile.manifest.id);
  if (!dir.startsWith(base + path.sep)) throw new Error('Invalid profile id');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(path.join(dir, 'profile.yaml'), stringifyYaml(profile.manifest));
  await rm(path.join(dir, 'profile.json'), { force: true });
  for (const kind of LAYER_KINDS) {
    const file = `${kind}.yaml`;
    const doc = profile.layers[kind];
    if (doc && typeof doc === 'object') {
      await writeFile(path.join(dir, file), stringifyYaml(doc));
    } else {
      await rm(path.join(dir, file), { force: true });
    }
    await rm(path.join(dir, `${kind}.json`), { force: true });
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
        const manifest = parseYaml(
          await readFile(path.join(base, entry, 'profile.yaml'), 'utf8').catch(() =>
            readFile(path.join(base, entry, 'profile.json'), 'utf8'),
          ),
        );
        const layers: Record<string, unknown> = {};
        for (const kind of LAYER_KINDS) {
          try {
            layers[kind] = parseYaml(
              await readFile(path.join(base, entry, `${kind}.yaml`), 'utf8').catch(() =>
                readFile(path.join(base, entry, `${kind}.json`), 'utf8'),
              ),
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
 * User profile folders on disk: .data/user-profiles/<userId>/<profileId>/
 * {profile,layout,color,ui-icons,file-icons,context-menu,keybindings,video}.json — the same folder
 * shape as the built-ins in repo .data/resourcepacks/. The settings record
  const base = path.join(ROOT, '.data', 'user-profiles');
  await writeFile(path.join(dir, 'profile.json'), `${JSON.stringify(profile.manifest, null, 2)}\n`);
    const file = `${kind}.json`;
      await writeFile(path.join(dir, file), `${JSON.stringify(doc, null, 2)}\n`);
  /** Mirror the account's user profiles to .data/user-profiles/<userId>/. */
        const manifest = JSON.parse(await readFile(path.join(base, entry, 'profile.json'), 'utf8'));
            layers[kind] = JSON.parse(
              await readFile(path.join(base, entry, `${kind}.json`), 'utf8'),

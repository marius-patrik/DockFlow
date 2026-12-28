import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { trashRootForUser } from './trash-root-for-user';
import type { TrashEntryMeta, TrashKind, TrashOrigin } from './trash-types';

/**
 * Mint one trash entry directory (`<id>/metadata.json`, payload lands
 * at `<id>/payload` via move/snapshot) and return its metadata.
 */
export async function createTrashEntry(input: {
  userId: string;
  originalPath: string;
  repoRoot: string;
  origin: TrashOrigin;
  kind: TrashKind;
  now?: number;
}): Promise<TrashEntryMeta> {
  const now = input.now ?? Date.now();
  const meta: TrashEntryMeta = {
    id: `${now.toString(36)}-${randomUUID().replace(/-/g, '').slice(0, 16)}`,
    originalPath: input.originalPath,
    repoRoot: input.repoRoot,
    deletedAt: new Date(now).toISOString(),
    origin: input.origin,
    kind: input.kind,
  };
  const dir = path.join(trashRootForUser(input.userId), meta.id);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'metadata.json'), JSON.stringify(meta), 'utf8');
  return meta;
}

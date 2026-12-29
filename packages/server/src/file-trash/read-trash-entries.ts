import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { isTrashEntryId } from './is-trash-entry-id';
import { parseTrashMetadata } from './parse-trash-metadata';
import { trashRootForUser } from './trash-root-for-user';
import type { TrashEntryMeta } from './trash-types';

/** All parseable entries for one account, newest first. */
export async function readTrashEntries(userId: string): Promise<TrashEntryMeta[]> {
  const root = trashRootForUser(userId);
  const names = await readdir(root).catch(() => [] as string[]);
  const entries: TrashEntryMeta[] = [];
  for (const name of names) {
    if (!isTrashEntryId(name)) continue;
    const raw = await readFile(path.join(root, name, 'metadata.json'), 'utf8').catch(() => null);
    const meta = raw === null ? null : parseTrashMetadata(raw);
    if (meta && meta.id === name) entries.push(meta);
  }
  return entries.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

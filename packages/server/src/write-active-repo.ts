import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ActiveRepo, ActiveRepoRecord } from './active-repo';
import { recordPath } from './active-repo-record-path';
import { readActiveRepoRecord } from './read-active-repo-record';

export async function writeActiveRepo(
  userId: string,
  repo: ActiveRepo,
  hostKey = 'local',
): Promise<ActiveRepoRecord> {
  const previous = await readActiveRepoRecord(userId, hostKey);
  const recent = [repo, ...previous.recent.filter((entry) => entry.id !== repo.id)].slice(0, 8);
  const record: ActiveRepoRecord = { active: repo, recent };
  const file = recordPath(userId, hostKey);
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  await writeFile(file, JSON.stringify(record, null, 2), { encoding: 'utf8', mode: 0o600 });
  return record;
}

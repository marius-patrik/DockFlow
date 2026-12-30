import { readFile } from 'node:fs/promises';
import { type ActiveRepo, type ActiveRepoRecord, DEFAULT_REPO } from './active-repo';
import { recordPath } from './active-repo-record-path';
import { resolveRepoRoot } from './resolve-repo-root';

function parseActiveRepo(raw: unknown): ActiveRepo | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.id !== 'string' || typeof record.label !== 'string') return null;
  return {
    id: record.id,
    label: record.label,
    fullName: typeof record.fullName === 'string' ? record.fullName : null,
  };
}

export async function readActiveRepoRecord(
  userId: string,
  hostKey = 'local',
): Promise<ActiveRepoRecord> {
  try {
    const parsed = JSON.parse(await readFile(recordPath(userId, hostKey), 'utf8')) as Record<
      string,
      unknown
    >;
    const active = parseActiveRepo(parsed.active);
    const recent = Array.isArray(parsed.recent)
      ? parsed.recent.map(parseActiveRepo).filter((entry) => entry !== null)
      : [];
    if (active && (hostKey !== 'local' || (await resolveRepoRoot(active.id)))) {
      return { active, recent };
    }
  } catch {
    // No record yet, or the repo vanished: Dockflow is the default.
  }
  return {
    active: hostKey === 'local' ? DEFAULT_REPO : { id: 'remote:.', label: 'Home', fullName: null },
    recent: [],
  };
}

import path from 'node:path';
import { BASE_DIR_RE, type PitrConfig, type PitrPrunePlan, WAL_FILE_RE } from './pitr-core';

/**
 * Retention plan (pure over directory listings): base backups older
 * than the window go, except the newest always stays; WAL segments
 * older than the oldest kept backup's start segment go. Segment names
 * sort chronologically within a timeline.
 */
export function planPitrPrune(input: {
  config: PitrConfig;
  baseEntries: { name: string; startWalFile: string | null }[];
  walFiles: string[];
  now?: Date | undefined;
}): PitrPrunePlan {
  const now = input.now ?? new Date();
  const cutoff = now.getTime() - input.config.retentionDays * 24 * 60 * 60 * 1000;
  const bases = input.baseEntries
    .filter((entry) => BASE_DIR_RE.test(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  const keep: typeof bases = [];
  const remove: typeof bases = [];
  bases.forEach((entry, index) => {
    const stamp = (entry.name.match(BASE_DIR_RE)?.[1] ?? '').replace(
      /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/,
      '$1-$2-$3T$4:$5:$6Z',
    );
    const isNewest = index === bases.length - 1;
    if (isNewest || new Date(stamp).getTime() >= cutoff) keep.push(entry);
    else remove.push(entry);
  });
  const oldestKeptWal =
    keep
      .map((entry) => entry.startWalFile)
      .filter(Boolean)
      .sort()[0] ?? null;
  const removeWalFiles = oldestKeptWal
    ? input.walFiles.filter((name) => WAL_FILE_RE.test(name) && name < oldestKeptWal).sort()
    : [];
  return {
    removeBaseBackups: remove.map((entry) => path.join(input.config.baseDir, entry.name)),
    removeWalFiles: removeWalFiles.map((name) => path.join(input.config.walDir, name)),
    keepBaseBackups: keep.map((entry) => path.join(input.config.baseDir, entry.name)),
  };
}

import type { CommitRecord } from './autonomy-metrics';

/** Parse `git log --format=%H%x1f%P%x1f%ct%x1f%s%x1e` output. */
export function parseGitLog(text: string): CommitRecord[] {
  const records: CommitRecord[] = [];
  for (const chunk of text.split('\x1e')) {
    const line = chunk.trim();
    if (!line) continue;
    const [hash, parents, time, ...rest] = line.split('\x1f');
    if (!hash || time === undefined || !/^\d+$/.test(time)) continue;
    records.push({
      hash,
      parents: parents ? parents.split(' ').filter(Boolean) : [],
      time: Number(time),
      subject: rest.join('\x1f'),
    });
  }
  return records;
}

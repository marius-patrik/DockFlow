import type { ParityCount } from './parity-count';

export function totalParityCounts(counts: ParityCount[]): ParityCount {
  const done = counts.reduce((n, c) => n + c.done, 0);
  const open = counts.reduce((n, c) => n + c.open, 0);
  return { file: 'total', done, open, total: done + open };
}

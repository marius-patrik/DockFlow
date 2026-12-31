import { MIGRATIONS_DIR } from './migration-renumber';

export const snapshotPath = (idx: number): string =>
  `${MIGRATIONS_DIR}/meta/${String(idx).padStart(4, '0')}_snapshot.json`;

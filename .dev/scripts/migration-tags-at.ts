import path from 'node:path';
import { git } from './git';
import { lines } from './landing-merge-lines';
import { MIGRATIONS_DIR } from './migration-renumber';

export async function migrationTagsAt(dir: string, ref: string): Promise<string[]> {
  const listed = await git(['ls-tree', '--name-only', ref, `${MIGRATIONS_DIR}/`], dir);
  if (listed.code !== 0) return [];
  return lines(listed.out)
    .filter((f) => f.endsWith('.sql'))
    .map((f) => path.basename(f, '.sql'));
}

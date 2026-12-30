import { lstatSync } from 'node:fs';
import path from 'node:path';
import { root } from './ci-changes';

/** A symlinked .md could retarget at non-doc content; never fast-path it. */
export function hasSymlink(files: string[], baseDir: string = root): boolean {
  return files.some((f) => {
    try {
      return lstatSync(path.join(baseDir, f)).isSymbolicLink();
    } catch {
      return false; // deleted file: nothing to retarget
    }
  });
}

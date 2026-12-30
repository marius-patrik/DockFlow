import { basename } from './project-lifecycle-basename';
import { dirname } from './project-lifecycle-dirname';
import { joinPath } from './project-lifecycle-join-path';

/** Save a Copy: `<name>-copy.<ext>` (then `-copy-2`, …) beside the original. */
export function saveCopyPath(path: string, existingPaths: string[] = []): string {
  const existing = new Set(existingPaths);
  const dir = dirname(path);
  const base = basename(path);
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : '';
  for (let n = 1; ; n++) {
    const candidate = joinPath(dir, `${stem}-copy${n > 1 ? `-${n}` : ''}${ext}`);
    if (!existing.has(candidate)) return candidate;
  }
}

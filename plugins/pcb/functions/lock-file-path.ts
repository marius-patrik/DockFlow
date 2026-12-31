import { basename } from './project-lifecycle-basename';
import { dirname } from './project-lifecycle-dirname';
import { joinPath } from './project-lifecycle-join-path';

export function lockFilePath(path: string): string {
  return joinPath(dirname(path), `~${basename(path)}.lck`);
}

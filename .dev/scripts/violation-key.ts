import type { Violation } from './import-boundaries';
import { toPosixPath } from './posix-path';

export function violationKey(v: Violation): string {
  return `${toPosixPath(v.file)} -> ${v.specifier}`;
}

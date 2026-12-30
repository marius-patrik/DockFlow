import { CLOSED_FILES_CAP } from './pinned-tabs';

/** Push a closed editor path onto the recently-closed stack (most
 * recent first, deduped, capped). */
export function pushClosedFile(
  stack: readonly string[],
  path: string,
  cap: number = CLOSED_FILES_CAP,
): string[] {
  return [path, ...stack.filter((entry) => entry !== path)].slice(0, cap);
}

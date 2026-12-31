import { resolveHotExit } from './resolve-hot-exit';

/** Only `off` prompts before leaving with dirty editors. */
export function hotExitPromptsOnLeave(value: unknown, dirtyCount: number): boolean {
  return resolveHotExit(value) === 'off' && dirtyCount > 0;
}

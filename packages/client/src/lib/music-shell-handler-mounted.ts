import { musicShellState } from './music-shell';

export function musicShellHandlerMounted(): boolean {
  return musicShellState.handler !== null;
}

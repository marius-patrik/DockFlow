import { musicShellState } from '@dockflow/plugin-music/functions/music-shell';

export function musicShellHandlerMounted(): boolean {
  return musicShellState.handler !== null;
}

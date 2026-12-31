/** Composes the Music panel hooks in their original order. */
import { useMusicPanelCore } from './use-music-panel-core';
import { useMusicPanelPlayback } from './use-music-panel-playback';
import { useMusicPanelShell } from './use-music-panel-shell';

export function useMusicPanel() {
  const core = useMusicPanelCore();
  const playback = useMusicPanelPlayback({ ...core });
  const shell = useMusicPanelShell({ ...core, ...playback });
  return { ...core, ...playback, ...shell };
}

export type MusicPanelContext = ReturnType<typeof useMusicPanel>;

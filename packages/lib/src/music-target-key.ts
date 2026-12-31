import type { MusicFocusTarget } from '@dockflow/lib/music-shell';

export function musicTargetKey(target: MusicFocusTarget): string {
  return `music-${target.kind}:${target.id}`;
}

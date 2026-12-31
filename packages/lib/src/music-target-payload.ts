import type { MusicFocusTarget } from '@dockflow/lib/music-shell';

export function musicTargetPayload(target: MusicFocusTarget): Record<string, string> {
  return { id: target.id, label: target.label, 'track-ids': target.trackIds.join(',') };
}

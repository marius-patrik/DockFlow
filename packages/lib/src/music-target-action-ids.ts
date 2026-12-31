import type { MusicFocusTarget } from '@dockflow/lib/music-shell';

/**
 * Action ids a target offers, in menu order. Track targets get the
 * full set; collections (album/artist/playlist) play/enqueue/send.
 * Pure so the catalogue is unit-testable; the panel binds handlers.
 */
export function musicTargetActionIds(target: MusicFocusTarget): string[] {
  if (target.trackIds.length === 0) return [];
  const base = ['music.target.play', 'music.target.play-next', 'music.target.add-to-queue'];
  if (target.kind === 'track') {
    return [
      ...base,
      'music.target.favourite',
      'music.target.edit-metadata',
      'music.target.send-to-agent',
      'music.target.remove',
    ];
  }
  return [...base, 'music.target.send-to-agent'];
}

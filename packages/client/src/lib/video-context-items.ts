import type { VideoContextItem, VideoContextTarget } from './video-interface';

/** Target-aware context menu items (ids map to panel commands; the
 * shell context-menu customisation layer filters/renames/reorders). */
export function videoContextItems(
  target: VideoContextTarget,
  state: { playing?: boolean; hasMedia?: boolean } = {},
): VideoContextItem[] {
  if (target === 'surface') {
    if (!state.hasMedia)
      return [
        { id: 'video.openFile', label: 'Open file…', group: 'primary' },
        { id: 'video.openUrl', label: 'Open URL…', group: 'primary' },
      ];
    return [
      {
        id: 'video.togglePlay',
        label: state.playing ? 'Pause' : 'Play',
        group: 'primary',
      },
      { id: 'video.stop', label: 'Stop', group: 'playback' },
      { id: 'video.snapshot', label: 'Take snapshot', group: 'playback' },
      { id: 'video.bookmark', label: 'Add bookmark', group: 'playback' },
      { id: 'video.fullscreen', label: 'Fullscreen', group: 'playback' },
      { id: 'video.pip', label: 'Picture in picture', group: 'playback' },
    ];
  }
  if (target === 'playlist-item')
    return [
      { id: 'video.queuePlay', label: 'Play now', group: 'primary' },
      { id: 'video.queueNext', label: 'Play next', group: 'playback' },
      { id: 'video.queueRemove', label: 'Remove from queue', group: 'library' },
      { id: 'video.queueClearWatched', label: 'Clear watched', group: 'library' },
    ];
  return [
    { id: 'video.libraryPlay', label: 'Play', group: 'primary' },
    { id: 'video.libraryEnqueue', label: 'Add to queue', group: 'playback' },
    { id: 'video.libraryFavourite', label: 'Toggle favourite', group: 'library' },
    { id: 'video.libraryMarkWatched', label: 'Mark watched', group: 'library' },
  ];
}

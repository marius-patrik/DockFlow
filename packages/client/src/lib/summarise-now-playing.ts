import type {
  NowPlayingDeviceLike,
  NowPlayingQueueLike,
} from '@dockflow/plugin-music/functions/music-automation';

/** One now-playing summary from the persisted queue + device states. */
export function summariseNowPlaying(
  queue: NowPlayingQueueLike | null,
  devices: NowPlayingDeviceLike[],
) {
  const current =
    queue && queue.currentIndex >= 0 ? (queue.items[queue.currentIndex] ?? null) : null;
  const freshest = [...devices].sort((a, b) => b.lastSeenMs - a.lastSeenMs)[0] ?? null;
  return {
    current,
    queueLength: queue?.items.length ?? 0,
    currentIndex: queue?.currentIndex ?? -1,
    contextLabel: queue?.contextLabel ?? '',
    shuffle: queue?.shuffle ?? false,
    repeat: queue?.repeat ?? 'off',
    playing: freshest?.state.playing ?? false,
    positionSec: freshest?.state.positionSec ?? 0,
    durationSec: freshest?.state.durationSec ?? 0,
    volume: freshest?.state.volume ?? null,
    device: freshest
      ? { deviceId: freshest.deviceId, name: freshest.name, online: freshest.online }
      : null,
    devicesOnline: devices.filter((device) => device.online).length,
  };
}

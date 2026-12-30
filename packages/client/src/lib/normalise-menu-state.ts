import type { VideoMenuState } from './video-menus';

export function normaliseMenuState(
  input: Partial<VideoMenuState> | null | undefined,
): VideoMenuState {
  const count = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return {
    hasMedia: input?.hasMedia === true,
    playing: input?.playing === true,
    audioTracks: count(input?.audioTracks),
    videoTracks: count(input?.videoTracks),
    subtitleTracks: count(input?.subtitleTracks),
    queueLength: count(input?.queueLength),
    isDisc: input?.isDisc === true,
    isNetwork: input?.isNetwork === true,
  };
}

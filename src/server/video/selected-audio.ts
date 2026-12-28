import type { VideoSession } from './video-session-state';

export function selectedAudio(session: VideoSession) {
  const audios = session.probe.streams.filter((s) => s.kind === 'audio');
  return (
    audios.find((s) => s.index === session.options.audioStream) ??
    audios.find((s) => s.isDefault) ??
    audios[0]
  );
}

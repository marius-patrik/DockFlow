import type { HealthTrack, TrackFileState, TrackHealth } from './music-library-health';

export function classifyTrackHealth(track: HealthTrack, file: TrackFileState): TrackHealth {
  if (track.residency === 'remote') {
    return { trackId: track.id, state: 'remote', reasons: ['no local file'] };
  }
  if (track.residency === 'client') {
    return {
      trackId: track.id,
      state: 'client-unverified',
      reasons: ['file lives on the client device'],
    };
  }
  if (!track.location || !file.exists) {
    return { trackId: track.id, state: 'missing', reasons: ['server object not found'] };
  }
  const reasons: string[] = [];
  if (file.sizeBytes === 0) reasons.push('zero-byte file');
  if (file.probeOk === false) reasons.push(file.probeError ?? 'ffprobe found no audio stream');
  if (reasons.length > 0) return { trackId: track.id, state: 'corrupt', reasons };
  return { trackId: track.id, state: 'ok', reasons: [] };
}

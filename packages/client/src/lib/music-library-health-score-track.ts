import type { DuplicateScore, HealthTrack } from './music-library-health';
import { isLosslessFormat } from './music-library-health-is-lossless-format';

export function scoreTrack(track: HealthTrack): DuplicateScore {
  let score = 0;
  const reasons: string[] = [];
  if (track.residency === 'server') {
    score += 40;
    reasons.push('server copy');
  } else if (track.residency === 'client') {
    score += 20;
    reasons.push('client-device copy');
  }
  if (isLosslessFormat(track.format)) {
    score += 30;
    reasons.push(`lossless ${track.format}`);
  }
  if (track.sizeBytes && track.durationMs) {
    // Bytes per second ~ bitrate: 320 kbps ≈ 40 kB/s caps the bonus.
    const kbps = ((track.sizeBytes / (track.durationMs / 1000)) * 8) / 1000;
    const bonus = Math.min(20, Math.round(kbps / 64));
    score += bonus;
    if (bonus > 0) reasons.push(`~${Math.round(kbps)} kbps`);
  } else if (track.sizeBytes) {
    score += Math.min(10, Math.round(track.sizeBytes / 5_000_000));
  }
  const completeness = [track.album, track.artist, track.artworkUrl].filter(Boolean).length;
  score += completeness * 2;
  if (track.favourite) {
    score += 5;
    reasons.push('favourite');
  }
  score += Math.min(5, Math.max(0, track.rating));
  return { trackId: track.id, score, reasons };
}

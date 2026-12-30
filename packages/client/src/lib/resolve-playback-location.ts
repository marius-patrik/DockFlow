import {
  KIND_BASE,
  type ResolveContext,
  type ResolvedCandidate,
  type TrackLocation,
} from './music-residency';

/**
 * Pick the best copy for this device: same-device client copy, then
 * server original, remote stream, owner-device relay, YouTube embed.
 * Unavailable copies are skipped with a stated reason; the preferred
 * copy wins ties it can actually play.
 */
export function resolvePlaybackLocation(
  locations: TrackLocation[],
  context: ResolveContext = {},
): { winner: TrackLocation | null; candidates: ResolvedCandidate[] } {
  const candidates = locations.map((location): ResolvedCandidate => {
    let score = KIND_BASE[location.kind];
    let playable = true;
    let reason = 'available';
    if (location.availability === 'missing') {
      playable = false;
      reason = 'missing';
    } else if (location.availability === 'permission-needed') {
      playable = false;
      reason = 'permission-needed';
    } else if (location.availability === 'offline') {
      playable = false;
      reason = 'device-offline';
    }
    if (location.kind === 'client') {
      if (context.deviceId && location.deviceId === context.deviceId) {
        score += 200;
        reason = playable ? 'same-device' : reason;
      } else if (location.deviceId && context.deviceId) {
        playable = false;
        reason = 'other-device';
      }
    }
    if (location.kind === 'server' && context.serverReachable === false) {
      playable = false;
      reason = 'server-unreachable';
    }
    if (location.kind === 'relay' && location.availability === 'unknown') {
      score -= 50;
      reason = playable ? 'relay-unconfirmed' : reason;
    }
    if (!location.uri && location.kind !== 'server') {
      playable = false;
      reason = 'no-uri';
    }
    if (location.preferred) score += 120;
    if (context.preferLossless && location.lossless) score += 60;
    if (
      context.maxBitrateKbps &&
      location.bitrateKbps &&
      location.bitrateKbps > context.maxBitrateKbps
    ) {
      // A server copy can transcode down; a fixed remote file cannot.
      score -= location.kind === 'server' ? 10 : 150;
      if (playable) reason = location.kind === 'server' ? 'server-transcode' : 'over-bitrate-cap';
    }
    if (!playable) score -= 1000;
    return { location, score, playable, reason };
  });
  candidates.sort((a, b) => b.score - a.score);
  return {
    winner: candidates.find((candidate) => candidate.playable)?.location ?? null,
    candidates,
  };
}

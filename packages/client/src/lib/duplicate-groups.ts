import type { DuplicateGroup, HealthTrack } from './music-library-health';
import { foldKey } from './music-library-health-fold-key';
import { scoreTrack } from './music-library-health-score-track';
import { normalizeIsrc } from './normalize-isrc';

/**
 * Groups recordings that are the same track. ISRC groups first; the
 * rest cluster by folded artist + title with durations within 2 s
 * (unknown durations cluster only within the same album).
 */
export function duplicateGroups(tracks: HealthTrack[]): DuplicateGroup[] {
  const groups: DuplicateGroup[] = [];
  const claimed = new Set<number>();

  const pushGroup = (key: string, reason: 'isrc' | 'metadata', members: HealthTrack[]) => {
    if (members.length < 2) return;
    const scores = members
      .map(scoreTrack)
      .sort((a, b) => b.score - a.score || a.trackId - b.trackId);
    const keepBestId = scores[0]?.trackId ?? members[0]?.id ?? 0;
    for (const member of members) claimed.add(member.id);
    groups.push({
      key,
      reason,
      trackIds: members.map((member) => member.id),
      keepBestId,
      scores,
      reclaimableBytes: members
        .filter((member) => member.id !== keepBestId)
        .reduce((sum, member) => sum + (member.sizeBytes ?? 0), 0),
    });
  };

  const byIsrc = new Map<string, HealthTrack[]>();
  for (const track of tracks) {
    const isrc = normalizeIsrc(track.isrc);
    if (!isrc) continue;
    byIsrc.set(isrc, [...(byIsrc.get(isrc) ?? []), track]);
  }
  for (const [isrc, members] of byIsrc) pushGroup(`isrc:${isrc}`, 'isrc', members);

  const byMeta = new Map<string, HealthTrack[]>();
  for (const track of tracks) {
    if (claimed.has(track.id)) continue;
    const key = `${foldKey(track.artist)}|${foldKey(track.title)}`;
    if (key === '|') continue;
    byMeta.set(key, [...(byMeta.get(key) ?? []), track]);
  }
  for (const [key, members] of byMeta) {
    if (members.length < 2) continue;
    // Unknown durations cluster only within the same album.
    const unknownByAlbum = new Map<string, HealthTrack[]>();
    for (const track of members) {
      if (track.durationMs != null || !track.album) continue;
      const albumKey = foldKey(track.album);
      unknownByAlbum.set(albumKey, [...(unknownByAlbum.get(albumKey) ?? []), track]);
    }
    for (const cluster of unknownByAlbum.values()) pushGroup(`meta:${key}`, 'metadata', cluster);
    // Cluster known durations by proximity to the cluster head.
    const sorted = members
      .filter((track) => track.durationMs != null)
      .sort((a, b) => (a.durationMs ?? 0) - (b.durationMs ?? 0));
    let cluster: HealthTrack[] = [];
    const flush = () => {
      pushGroup(`meta:${key}`, 'metadata', cluster);
      cluster = [];
    };
    for (const track of sorted) {
      const head = cluster[0];
      if (!head) {
        cluster = [track];
        continue;
      }
      const close = Math.abs((track.durationMs ?? 0) - (head.durationMs ?? 0)) <= 2000;
      if (close) cluster.push(track);
      else {
        flush();
        cluster = [track];
      }
    }
    flush();
  }

  return groups.sort((a, b) => b.reclaimableBytes - a.reclaimableBytes);
}

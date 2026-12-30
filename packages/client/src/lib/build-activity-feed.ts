import type { ActivityEntry, ShareKind, ShareVisibility } from './music-social';

/**
 * Assemble the followed-accounts activity feed: public shares always,
 * recent plays only from accounts that opted into showing them, never
 * from blocked accounts. Newest first, capped.
 */
export function buildActivityFeed(input: {
  shares: Array<{
    userId: string;
    userName: string;
    title: string;
    artist: string;
    kind: ShareKind;
    visibility: ShareVisibility;
    revoked: boolean;
    token: string;
    createdAtMs: number;
  }>;
  plays: Array<{
    userId: string;
    userName: string;
    title: string;
    artist: string;
    playedAtMs: number;
    showRecentPlays: boolean;
  }>;
  blockedUserIds: ReadonlySet<string>;
  limit?: number | undefined;
}): ActivityEntry[] {
  const entries: ActivityEntry[] = [];
  for (const share of input.shares) {
    if (share.visibility !== 'public' || share.revoked) continue;
    if (input.blockedUserIds.has(share.userId)) continue;
    entries.push({
      kind: 'share',
      userId: share.userId,
      userName: share.userName,
      title: share.title,
      artist: share.artist,
      atMs: share.createdAtMs,
      token: share.token,
      shareKind: share.kind,
    });
  }
  for (const play of input.plays) {
    if (!play.showRecentPlays) continue;
    if (input.blockedUserIds.has(play.userId)) continue;
    entries.push({
      kind: 'play',
      userId: play.userId,
      userName: play.userName,
      title: play.title,
      artist: play.artist,
      atMs: play.playedAtMs,
      token: null,
      shareKind: null,
    });
  }
  return entries.sort((a, b) => b.atMs - a.atMs).slice(0, input.limit ?? 50);
}

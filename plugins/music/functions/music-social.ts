/**
 * Music slice 17: social & sharing pure logic (.agents/requirements/music-app.md).
 * Share-link build/parse with start-at timestamps, privacy settings,
 * share visibility decisions (revoked/expired/blocked), activity-feed
 * assembly respecting per-surface privacy, top-artist aggregation and
 * share-card SVG generation. No I/O: the server owns persistence and
 * rasterises the card; the panel renders the same shapes.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
export type ShareKind = 'track' | 'album' | 'playlist';
export type ShareVisibility = 'link' | 'public';

export interface SharedTrackSnapshot {
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  isrc: string | null;
  artworkUrl: string | null;
  previewUrl: string | null;
  genre: string;
  year: number | null;
}

export interface SocialPrivacy {
  profilePublic: boolean;
  showTopArtists: boolean;
  showRecentPlays: boolean;
  showPublicPlaylists: boolean;
  bio: string;
}

export const DEFAULT_SOCIAL_PRIVACY: SocialPrivacy = {
  profilePublic: false,
  showTopArtists: false,
  showRecentPlays: false,
  showPublicPlaylists: false,
  bio: '',
};

/** Normalise stored/partial privacy settings; unknown shapes get defaults. */
export function parseSocialPrivacy(value: unknown): SocialPrivacy {
  if (!value || typeof value !== 'object') return { ...DEFAULT_SOCIAL_PRIVACY };
  const raw = value as Record<string, unknown>;
  return {
    profilePublic: raw.profilePublic === true,
    showTopArtists: raw.showTopArtists === true,
    showRecentPlays: raw.showRecentPlays === true,
    showPublicPlaylists: raw.showPublicPlaylists === true,
    bio: typeof raw.bio === 'string' ? raw.bio.slice(0, 280) : '',
  };
}

/** Share tokens are URL-safe random strings; anything else is not a token. */
export function isShareToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{16,64}$/.test(value);
}

/** Clamp a start-at offset to a sane range (0 .. 24 h). */
export function clampStartSec(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(Math.floor(value), 24 * 60 * 60);
}

/** Parse "90", "1:30" or "1:02:03" into seconds; null when unparsable. */
export function parseTimestamp(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) return clampStartSec(Number(text));
  const match = text.match(/^(?:(\d+):)?([0-5]?\d):([0-5]\d)$/);
  if (!match) return null;
  const hours = match[1] ? Number(match[1]) : 0;
  return clampStartSec(hours * 3600 + Number(match[2]) * 60 + Number(match[3]));
}

/** Format seconds as m:ss (or h:mm:ss past an hour). */
export function formatTimestamp(totalSec: number): string {
  const sec = clampStartSec(totalSec);
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  const mm = hours > 0 ? String(minutes).padStart(2, '0') : String(minutes);
  return `${hours > 0 ? `${hours}:` : ''}${mm}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Build a share link. The link is app-relative so it works on whatever
 * origin Dockflow is served from (Mac tunnel, tailnet, Tauri); `t`
 * carries the start-at offset in seconds when non-zero.
 */
export function buildShareLink(token: string, startSec = 0): string {
  const params = new URLSearchParams({ musicShare: token });
  const start = clampStartSec(startSec);
  if (start > 0) params.set('t', String(start));
  return `/?${params.toString()}`;
}

/** Extract { token, startSec } from a pasted link or bare token. */
export function parseShareLink(value: string): { token: string; startSec: number } | null {
  const text = value.trim();
  if (!text) return null;
  if (isShareToken(text)) return { token: text, startSec: 0 };
  try {
    const url = new URL(text, 'http://dockflow.local');
    const token = url.searchParams.get('musicShare') ?? '';
    if (!isShareToken(token)) return null;
    const t = url.searchParams.get('t');
    return { token, startSec: t ? (parseTimestamp(t) ?? 0) : 0 };
  } catch (error) {
    ignoreCaughtError('parse share link', error, 'an unparseable URL is the invalid-input outcome');
    return null;
  }
}

export type ShareAccess = 'ok' | 'revoked' | 'expired' | 'blocked' | 'private';

/**
 * Decide whether a viewer may open a share. The owner always can (even
 * revoked/expired, so they can inspect what they shared); a block in
 * either direction hides it; public shares are listable, link shares
 * need the token (possession is the permission, checked by caller
 * resolving by token — `viaToken`).
 */
export function shareAccess(input: {
  ownerId: string;
  viewerId: string;
  visibility: ShareVisibility;
  revoked: boolean;
  expiresAtMs: number | null;
  nowMs: number;
  blockedEitherWay: boolean;
  viaToken: boolean;
}): ShareAccess {
  if (input.ownerId === input.viewerId) return 'ok';
  if (input.blockedEitherWay) return 'blocked';
  if (input.revoked) return 'revoked';
  if (input.expiresAtMs !== null && input.expiresAtMs <= input.nowMs) return 'expired';
  if (input.visibility === 'link' && !input.viaToken) return 'private';
  return 'ok';
}

export interface TopArtist {
  artist: string;
  plays: number;
}

/** Aggregate play history into top artists (case-insensitive, stable). */
export function topArtists(plays: Array<{ artist: string }>, limit = 10): TopArtist[] {
  const counts = new Map<string, TopArtist>();
  for (const play of plays) {
    const artist = play.artist.trim();
    if (!artist) continue;
    const key = artist.toLowerCase();
    const entry = counts.get(key) ?? { artist, plays: 0 };
    entry.plays++;
    counts.set(key, entry);
  }
  return [...counts.values()]
    .sort((a, b) => b.plays - a.plays || a.artist.localeCompare(b.artist))
    .slice(0, Math.max(0, limit));
}

export interface ActivityEntry {
  kind: 'share' | 'play';
  userId: string;
  userName: string;
  title: string;
  artist: string;
  atMs: number;
  token: string | null;
  shareKind: ShareKind | null;
}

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

/** Validate a share comment body; returns the trimmed body or null. */
export function normalizeComment(value: string): string | null {
  const body = value.trim().replace(/\s+\n/g, '\n');
  if (!body || body.length > 500) return null;
  return body;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Deterministic two-stop gradient hues from a title (stable per share). */
export function shareCardHues(seed: string): { from: number; to: number } {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const from = hash % 360;
  return { from, to: (from + 60) % 360 };
}

/** Wrap text to at most `maxLines` lines of roughly `perLine` chars. */
export function wrapCardText(value: string, perLine: number, maxLines: number): string[] {
  const words = value.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (line && line.length + 1 + word.length > perLine) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines) {
    const joined = lines.join(' ');
    if (joined.length < value.trim().length) {
      lines[maxLines - 1] = `${(lines[maxLines - 1] ?? '').replace(/…$/, '')}…`;
    }
  }
  return lines.length > 0 ? lines : [''];
}

/**
 * Share-card artwork as a 1200×630 SVG (Open-Graph size). Artwork, when
 * supplied as a data URI, sits in a rounded square on the left; the
 * gradient is seeded by the title so a share always looks the same.
 * The server rasterises this to PNG with sharp.
 */
export function shareCardSvg(input: {
  title: string;
  artist: string;
  album: string;
  kind: ShareKind;
  ownerName: string;
  startSec: number;
  artworkDataUri: string | null;
}): string {
  const hues = shareCardHues(`${input.artist} ${input.title}`);
  const titleLines = wrapCardText(input.title, 26, 3);
  const titleSvg = titleLines
    .map(
      (line, index) =>
        `<text x="520" y="${238 + index * 64}" font-family="sans-serif" font-size="54" font-weight="700" fill="#ffffff">${escapeXml(line)}</text>`,
    )
    .join('');
  const subtitle = [input.artist, input.album].filter(Boolean).join(' · ');
  const kindLabel =
    input.kind === 'playlist' ? 'Playlist' : input.kind === 'album' ? 'Album' : 'Track';
  const start = input.startSec > 0 ? ` · starts at ${formatTimestamp(input.startSec)}` : '';
  const artwork = input.artworkDataUri
    ? `<clipPath id="art"><rect x="80" y="115" width="400" height="400" rx="24"/></clipPath><image href="${escapeXml(input.artworkDataUri)}" x="80" y="115" width="400" height="400" preserveAspectRatio="xMidYMid slice" clip-path="url(#art)"/>`
    : `<rect x="80" y="115" width="400" height="400" rx="24" fill="hsla(${hues.to},70%,45%,0.55)"/><text x="280" y="345" text-anchor="middle" font-family="sans-serif" font-size="160" fill="#ffffff">♪</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hues.from},65%,32%)"/><stop offset="1" stop-color="hsl(${hues.to},65%,18%)"/></linearGradient></defs><rect width="1200" height="630" fill="url(#bg)"/>${artwork}<text x="520" y="160" font-family="sans-serif" font-size="26" letter-spacing="4" fill="#ffffff" opacity="0.75">${escapeXml(kindLabel.toUpperCase())}${escapeXml(start)}</text>${titleSvg}<text x="520" y="${238 + titleLines.length * 64 + 16}" font-family="sans-serif" font-size="34" fill="#ffffff" opacity="0.9">${escapeXml(wrapCardText(subtitle, 38, 1)[0] ?? '')}</text><text x="520" y="560" font-family="sans-serif" font-size="26" fill="#ffffff" opacity="0.7">Shared by ${escapeXml(input.ownerName)} · Dockflow Music</text></svg>`;
}

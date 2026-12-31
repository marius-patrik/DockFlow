import { describe, expect, test } from 'bun:test';
import { buildActivityFeed } from '../../../packages/client/src/lib/build-activity-feed';
import { buildShareLink } from '../../../packages/client/src/lib/build-share-link';
import { formatTimestamp } from '../../../packages/client/src/lib/music-social-format-timestamp';
import { normalizeComment } from '../../../packages/client/src/lib/normalize-comment';
import { parseShareLink } from '../../../packages/client/src/lib/parse-share-link';
import { parseSocialPrivacy } from '../../../packages/client/src/lib/parse-social-privacy';
import { parseTimestamp } from '../../../packages/client/src/lib/parse-timestamp';
import { shareAccess } from '../../../packages/client/src/lib/share-access';
import { shareCardHues } from '../../../packages/client/src/lib/share-card-hues';
import { shareCardSvg } from '../../../packages/client/src/lib/share-card-svg';
import { topArtists } from '../../../packages/client/src/lib/top-artists';
import { wrapCardText } from '../../../packages/client/src/lib/wrap-card-text';

const TOKEN = 'AbCdEfGhIjKlMnOpQrStUv';

describe('music social', () => {
  test('privacy defaults private and normalises junk', () => {
    expect(parseSocialPrivacy(null).profilePublic).toBe(false);
    expect(parseSocialPrivacy({ profilePublic: true, bio: 'x'.repeat(400) }).bio.length).toBe(280);
    expect(parseSocialPrivacy({ showRecentPlays: 'yes' }).showRecentPlays).toBe(false);
  });

  test('share links round-trip with start-at timestamp', () => {
    const link = buildShareLink(TOKEN, 90);
    expect(link).toContain(`musicShare=${TOKEN}`);
    expect(parseShareLink(link)).toEqual({ token: TOKEN, startSec: 90 });
    expect(parseShareLink(`https://example.test${link}`)).toEqual({
      token: TOKEN,
      startSec: 90,
    });
    expect(parseShareLink(TOKEN)).toEqual({ token: TOKEN, startSec: 0 });
    expect(parseShareLink('https://example.test/?musicShare=nope')).toBeNull();
    expect(parseShareLink('not a link')).toBeNull();
  });

  test('timestamps parse and format', () => {
    expect(parseTimestamp('90')).toBe(90);
    expect(parseTimestamp('1:30')).toBe(90);
    expect(parseTimestamp('1:02:03')).toBe(3723);
    expect(parseTimestamp('1:99')).toBeNull();
    expect(formatTimestamp(90)).toBe('1:30');
    expect(formatTimestamp(3723)).toBe('1:02:03');
    expect(formatTimestamp(-5)).toBe('0:00');
  });

  test('share access honours owner, block, revoke, expiry, visibility', () => {
    const base = {
      ownerId: 'owner',
      viewerId: 'viewer',
      visibility: 'link' as const,
      revoked: false,
      expiresAtMs: null,
      nowMs: 1000,
      blockedEitherWay: false,
      viaToken: true,
    };
    expect(shareAccess(base)).toBe('ok');
    expect(shareAccess({ ...base, viewerId: 'owner', revoked: true })).toBe('ok');
    expect(shareAccess({ ...base, blockedEitherWay: true })).toBe('blocked');
    expect(shareAccess({ ...base, revoked: true })).toBe('revoked');
    expect(shareAccess({ ...base, expiresAtMs: 999 })).toBe('expired');
    expect(shareAccess({ ...base, viaToken: false })).toBe('private');
    expect(shareAccess({ ...base, viaToken: false, visibility: 'public' })).toBe('ok');
  });

  test('activity feed respects privacy, visibility and blocks', () => {
    const feed = buildActivityFeed({
      shares: [
        {
          userId: 'a',
          userName: 'A',
          title: 'Mix',
          artist: '',
          kind: 'playlist',
          visibility: 'public',
          revoked: false,
          token: TOKEN,
          createdAtMs: 300,
        },
        {
          userId: 'a',
          userName: 'A',
          title: 'Secret',
          artist: '',
          kind: 'track',
          visibility: 'link',
          revoked: false,
          token: TOKEN,
          createdAtMs: 400,
        },
        {
          userId: 'b',
          userName: 'B',
          title: 'Blocked mix',
          artist: '',
          kind: 'playlist',
          visibility: 'public',
          revoked: false,
          token: TOKEN,
          createdAtMs: 500,
        },
      ],
      plays: [
        {
          userId: 'a',
          userName: 'A',
          title: 'Song',
          artist: 'Yzomandias',
          playedAtMs: 200,
          showRecentPlays: true,
        },
        {
          userId: 'c',
          userName: 'C',
          title: 'Hidden play',
          artist: 'X',
          playedAtMs: 600,
          showRecentPlays: false,
        },
      ],
      blockedUserIds: new Set(['b']),
    });
    expect(feed.map((entry) => entry.title)).toEqual(['Mix', 'Song']);
  });

  test('top artists aggregate case-insensitively', () => {
    const top = topArtists([
      { artist: 'Yzomandias' },
      { artist: 'yzomandias' },
      { artist: 'Ektor' },
      { artist: ' ' },
    ]);
    expect(top[0]).toEqual({ artist: 'Yzomandias', plays: 2 });
    expect(top).toHaveLength(2);
  });

  test('comments normalise and cap', () => {
    expect(normalizeComment('  hello  ')).toBe('hello');
    expect(normalizeComment('   ')).toBeNull();
    expect(normalizeComment('x'.repeat(501))).toBeNull();
  });

  test('share card svg escapes, wraps and is deterministic', () => {
    const svg = shareCardSvg({
      title: 'A <very> long title that keeps going and going and going',
      artist: 'Yzomandias & friends',
      album: 'Zhůra',
      kind: 'track',
      ownerName: 'Alex',
      startSec: 90,
      artworkDataUri: null,
    });
    expect(svg).toContain('&lt;very&gt;');
    expect(svg).toContain('starts at 1:30');
    expect(svg).toContain('Shared by Alex');
    expect(shareCardHues('same')).toEqual(shareCardHues('same'));
    expect(wrapCardText('one two three four five', 7, 2)).toEqual(['one two', 'three…']);
  });
});

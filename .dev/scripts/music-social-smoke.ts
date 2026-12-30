/**
 * Music slice 17 smoke: share-link build/parse with timestamps,
 * privacy defaults, share-access decisions, activity-feed privacy,
 * top artists, share-card SVG + sharp PNG rasterisation, and MCP
 * projection of the social procedures.
 */
import sharp from 'sharp';
import { buildActivityFeed } from '../../packages/client/src/lib/build-activity-feed';
import { buildShareLink } from '../../packages/client/src/lib/build-share-link';
import { parseShareLink } from '../../packages/client/src/lib/parse-share-link';
import { parseSocialPrivacy } from '../../packages/client/src/lib/parse-social-privacy';
import { shareAccess } from '../../packages/client/src/lib/share-access';
import { shareCardSvg } from '../../packages/client/src/lib/share-card-svg';
import { topArtists } from '../../packages/client/src/lib/top-artists';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const token = 'AbCdEfGhIjKlMnOpQrStUvWx';
check('privacy defaults private', parseSocialPrivacy(null).profilePublic === false);
check('share link round-trip', parseShareLink(buildShareLink(token, 90))?.startSec === 90);
check(
  'revoked share hidden from viewer',
  shareAccess({
    ownerId: 'a',
    viewerId: 'b',
    visibility: 'public',
    revoked: true,
    expiresAtMs: null,
    nowMs: 1,
    blockedEitherWay: false,
    viaToken: true,
  }) === 'revoked',
);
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
      token,
      createdAtMs: 2,
    },
  ],
  plays: [
    {
      userId: 'a',
      userName: 'A',
      title: 'Hidden',
      artist: 'X',
      playedAtMs: 3,
      showRecentPlays: false,
    },
  ],
  blockedUserIds: new Set(),
});
check('feed hides private plays', feed.length === 1 && feed[0]!.kind === 'share');
check(
  'top artists',
  topArtists([{ artist: 'Yzomandias' }, { artist: 'Yzomandias' }])[0]!.plays === 2,
);

const svg = shareCardSvg({
  title: 'Co Ty Oči??',
  artist: 'Yzomandias',
  album: 'Zhůra',
  kind: 'track',
  ownerName: 'Alex',
  startSec: 42,
  artworkDataUri: null,
});
const png = await sharp(Buffer.from(svg)).png().toBuffer();
const meta = await sharp(png).metadata();
check(
  'share card png 1200x630',
  meta.width === 1200 && meta.height === 630 && meta.format === 'png',
  `${meta.width}x${meta.height}`,
);

const { musicSocialProcedures } = await import('../../packages/server/src/music-social');
const expected = [
  'socialProfile',
  'updateSocialProfile',
  'socialDirectory',
  'socialProfilePage',
  'followAccount',
  'blockAccount',
  'createShare',
  'myShares',
  'revokeShare',
  'resolveShare',
  'likeShare',
  'commentShare',
  'deleteShareComment',
  'reportShare',
  'saveSharedToLibrary',
  'shareCard',
  'activityFeed',
];
check(
  'social procedures present (auto-MCP)',
  expected.every((name) => name in musicSocialProcedures),
  `${Object.keys(musicSocialProcedures).length} procedures`,
);

if (failures > 0) {
  console.error(`${failures} failures`);
  process.exit(1);
}
console.log('music-social-smoke: all ok');

/**
 * Music slice 26 smoke: upload gate, client-path guard, explicit
 * labelling, licence catalogue, rate limiter, export shape, and
 * procedure presence in the router composition (auto-MCP source).
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildMusicDataExport } from '../../packages/client/src/lib/build-music-data-export';
import { explicitLabel } from '../../packages/client/src/lib/explicit-label';
import { REMOTE_SOURCE_LICENCES, TokenBucket } from '../../packages/client/src/lib/music-privacy';
import { validateClientRelPath } from '../../packages/client/src/lib/validate-client-rel-path';
import { validateMusicUpload } from '../../packages/client/src/lib/validate-music-upload';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const mp3 = [...[...'ID3'].map((c) => c.charCodeAt(0)), 4, 0, 0, 0];
check(
  'upload accepts real mp3',
  validateMusicUpload({ filename: 'a.mp3', sizeBytes: 10, header: mp3 }).ok,
);
check(
  'upload refuses disguised exe',
  !validateMusicUpload({ filename: 'a.mp3', sizeBytes: 10, header: [0x4d, 0x5a, 0x90, 0] }).ok,
);
check('client absolute path refused', !validateClientRelPath('/Users/x/a.mp3').ok);
check('client relative path ok', validateClientRelPath('Music/a.mp3').ok);
check(
  'provider explicitness wins',
  explicitLabel({ title: 'Song (Clean)', providerExplicitness: 'explicit' }) === 'explicit',
);
check('licence catalogue populated', REMOTE_SOURCE_LICENCES.length >= 8);
const bucket = new TokenBucket({ perMinute: 60, burst: 1, cacheTtlMs: 0 }, 0);
check('rate limiter burst + refill', bucket.tryConsume(0) === 0 && bucket.tryConsume(0) > 0);
const exported = buildMusicDataExport({
  exportedAt: new Date().toISOString(),
  tracks: [{ id: 1, favourite: true, location: '/srv/x', userId: 'u' }],
  playlists: [],
  queue: null,
  history: [],
  stations: [],
  podcasts: [],
  podcastEpisodes: [],
  podcastBookmarks: [],
  acquisitions: [],
  socialProfile: null,
  shares: [],
});
check(
  'export strips server locations',
  !JSON.stringify(exported).includes('/srv/x') && exported.counts.favourites === 1,
);

const router = await readFile(join(process.cwd(), 'packages/server/src/music.ts'), 'utf8');
check('privacy procedures composed into router', router.includes('musicPrivacyProcedures'));
const privacy = await readFile(join(process.cwd(), 'packages/server/src/music-privacy.ts'), 'utf8');
for (const name of ['privacyCatalogue', 'exportMyData', 'deleteMyMusicData', 'validateUpload']) {
  check(`procedure ${name} present`, privacy.includes(name));
}
const classify = await readFile(
  join(process.cwd(), 'packages/server/src/mcp/classify-tool.ts'),
  'utf8',
);
check('deleteMyMusicData confirmation-gated', classify.includes('music.deleteMyMusicData'));
const library = await readFile(
  join(process.cwd(), 'packages/server/src/music/library-procedures.ts'),
  'utf8',
);
check('upload gate wired', library.includes('validateMusicUpload'));
check('client path guard wired', library.includes('validateClientRelPath'));
const catalogue =
  (await readFile(join(process.cwd(), 'packages/server/src/music-catalogue.ts'), 'utf8')) +
  (await readFile(join(process.cwd(), 'packages/server/src/music-catalogue-depth.ts'), 'utf8'));
check('catalogue rate-limited', catalogue.includes('musicRemoteFetchJson'));
check('catalogue explicitness wired', catalogue.includes('trackExplicitness'));

if (failures) {
  console.error(`${failures} failure(s)`);
  process.exit(1);
}
console.log('music-privacy-smoke: all ok');

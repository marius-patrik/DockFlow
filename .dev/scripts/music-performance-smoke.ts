/**
 * Music slice 25 smoke: virtual window over 100k rows, search-index
 * timing at 100k tracks, bounded-cache eviction, scan planning and
 * procedure presence in the router composition (auto-MCP source).
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildMusicSearchIndex } from '../../packages/client/src/lib/build-music-search-index';
import { BoundedCache } from '../../packages/client/src/lib/music-performance';
import { virtualWindow } from '../../packages/client/src/lib/perf/virtual-window';
import { planScan } from '../../packages/client/src/lib/plan-scan';
import { searchMusicIndex } from '../../packages/client/src/lib/search-music-index';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const window = virtualWindow({
  scrollTop: 56 * 50_000,
  viewportHeight: 520,
  rowHeight: 56,
  count: 100_000,
});
check(
  '100k virtual window bounded',
  window.end - window.start < 30,
  `${window.end - window.start} rows`,
);

const many = Array.from({ length: 100_000 }, (_, i) => ({
  id: i,
  title: `Track ${i} ${i % 977 === 0 ? 'Yzomandias' : 'filler'}`,
  artist: `Artist ${i % 5000}`,
  album: `Album ${i % 9000}`,
  genre: 'Rap',
}));
const index = buildMusicSearchIndex(many);
const started = performance.now();
const hits = searchMusicIndex(index, 'yzomandias', 50);
const elapsed = performance.now() - started;
check('100k search hits', hits.length === 50, `${hits.length}`);
check('100k search under 100 ms', elapsed < 100, `${elapsed.toFixed(1)} ms`);

const cache = new BoundedCache<string, string>(2, 10, (value) => value.length);
cache.set('a', '12345');
cache.set('b', '12345');
cache.get('a');
cache.set('c', '12345');
check('bounded cache evicts LRU', cache.get('b') === undefined && cache.stats().bytes === 10);

const plan = planScan(['b.mp3', 'a.mp3', 'c.mp3'], ['a.mp3'], 1);
check('scan resume plan', plan.remaining.join(',') === 'b.mp3,c.mp3');

const routerSource = await readFile(
  join(import.meta.dir, '../../packages/server/src/music.ts'),
  'utf8',
);
check('procedures composed into router', routerSource.includes('musicPerformanceProcedures'));
const serverSource = await readFile(
  join(import.meta.dir, '../../packages/server/src/music-performance.ts'),
  'utf8',
);
for (const name of [
  'performanceCatalogue',
  'libraryPage',
  'artworkThumbnail',
  'artworkCacheStats',
  'clearArtworkCache',
  'scanHostFolder',
]) {
  check(`procedure ${name}`, serverSource.includes(`${name}:`));
}
check('artwork fetch SSRF-guarded', serverSource.includes('fetchUpstream'));
check('scan + cache clear host-gated', (serverSource.match(/hostProcedure/g) ?? []).length >= 2);

console.log(failures ? `${failures} failure(s)` : 'all ok');
process.exit(failures ? 1 : 0);

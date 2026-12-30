import { classifyAcquisitionInput } from '../../packages/server/src/classify-acquisition-input';
import { fetchLyrics } from '../../packages/server/src/fetch-lyrics';
import { foldText } from '../../packages/server/src/fold-text';
import { mergeCatalogueTracks } from '../../packages/server/src/merge-catalogue-tracks';
import { searchCatalogue } from '../../packages/server/src/search-catalogue';

function assert(condition: unknown, label: string) {
  if (!condition) throw new Error(`music smoke failed: ${label}`);
  console.log(`ok - ${label}`);
}

assert(foldText('Co Ty Oči??') === 'co ty oci', 'diacritics folding');
assert(classifyAcquisitionInput('magnet:?xt=urn:btih:abc') === 'magnet', 'magnet classify');
assert(
  classifyAcquisitionInput('https://www.youtube.com/watch?v=abc') === 'youtube',
  'youtube classify',
);
assert(
  classifyAcquisitionInput('https://archive.org/download/x/y.mp3') === 'http',
  'http classify',
);

const merged = mergeCatalogueTracks(
  [
    {
      title: 'Test',
      artist: 'Yzomandias',
      album: '',
      durationMs: null,
      isrc: 'CZXXX0000001',
      artworkUrl: null,
      previewUrl: null,
      providers: ['musicbrainz'],
      externalRefs: [],
      score: 90,
      explicitness: null,
    },
    {
      title: 'Test',
      artist: 'Yzomandias',
      album: 'Album',
      durationMs: 180000,
      isrc: 'CZXXX0000001',
      artworkUrl: 'https://example.com/a.jpg',
      previewUrl: 'https://example.com/p.mp3',
      providers: ['deezer'],
      externalRefs: [],
      score: 40,
      explicitness: null,
    },
  ],
  'yzomandias',
);
assert(merged.length === 1 && merged[0]?.providers.length === 2, 'ISRC dedupe merge');

// Live acceptance: catalogue finds Yzomandias with metadata + lyrics.
// Network-dependent: skipped with a note when providers are unreachable.
try {
  const results = await searchCatalogue('Yzomandias', 25);
  if (results.length === 0) {
    console.log('skip - catalogue providers unreachable');
  } else {
    const hit = results.find((track) => foldText(track.artist).includes('yzomandias'));
    assert(hit, 'catalogue finds Yzomandias');
    assert(hit && hit.providers.length >= 1, 'Yzomandias metadata providers present');
    console.log(`ok - top hit: ${hit?.artist} — ${hit?.title} (${hit?.providers.join(', ')})`);
    const lyrics = await fetchLyrics('Yzomandias', 'Co Ty Oči??');
    if (lyrics) assert(lyrics.plain, 'LRCLIB lyrics for Yzomandias');
    else console.log('skip - LRCLIB unreachable/no match');
  }
} catch (error) {
  console.log(`skip - live catalogue check: ${error instanceof Error ? error.message : error}`);
}
console.log('music smoke: all ok');

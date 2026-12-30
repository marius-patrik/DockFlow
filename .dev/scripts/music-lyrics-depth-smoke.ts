/**
 * Music lyrics depth smoke (slice 40): enhanced parse, karaoke,
 * embedded/sidecar, translation alignment, romanisation, badge,
 * snippet, save plan, procedure presence. Pure — no DB.
 */
import {
  alignLyricsTranslation,
  extractEmbeddedLyrics,
  karaokeProgress,
  lyricsAvailability,
  parseEnhancedLyrics,
  parseSidecarLyrics,
  planLyricsSave,
  romaniseLyrics,
  shareLyricSnippet,
} from '@dockflow/plugin-music/functions/music-lyrics-depth';
import { musicLyricsDepthProcedures } from '../../packages/server/src/music-lyrics-depth';

let failures = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    failures += 1;
    console.error(`FAIL ${name}`);
  }
}

const parsed = parseEnhancedLyrics(
  '[ti:T]\n[00:01.00]<00:01.00>Hello <00:01.50>world\n[00:03.00]Next',
);
check('word-synced parse', parsed.wordSynced && parsed.lines[0]?.words.length === 2);
const first = parsed.lines[0];
check('karaoke word', first != null && karaokeProgress(first, 1600).wordIndex === 1);
check('embedded', extractEmbeddedLyrics({ USLT: 'words' }).found);
check('sidecar', parseSidecarLyrics('Song.lrc', '[00:01.00]Hi').ok);
check('align', alignLyricsTranslation(parsed, parseEnhancedLyrics('[00:01.10]Hola')).paired === 1);
check('romanise', romaniseLyrics('Привет').text === 'Privet');
check('badge', lyricsAvailability({ sidecar: true }).badge === 'synced');
check('snippet', shareLyricSnippet(parsed.lines, { fromIndex: 0, toIndex: 0 }, { title: 'T' }).ok);
check(
  'save plan',
  planLyricsSave({ target: 'sidecar', lines: parsed.lines, trackFileName: 'S.flac' }).fileName ===
    'S.lrc',
);
for (const name of [
  'parseLyrics',
  'embeddedLyrics',
  'sidecarLyrics',
  'alignLyricsTranslation',
  'romaniseLyrics',
  'lyricsAvailability',
  'shareLyricSnippet',
  'planLyricsSave',
] as const) {
  check(`procedure ${name}`, name in musicLyricsDepthProcedures);
}

if (failures > 0) {
  console.error(`music-lyrics-depth-smoke: ${failures} failures`);
  process.exit(1);
}
console.log('music-lyrics-depth-smoke: all ok');

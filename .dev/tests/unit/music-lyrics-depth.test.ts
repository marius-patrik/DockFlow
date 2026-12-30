import { describe, expect, test } from 'bun:test';
import { alignLyricsTranslation } from '../../../packages/client/src/lib/align-lyrics-translation';
import { extractEmbeddedLyrics } from '../../../packages/client/src/lib/extract-embedded-lyrics';
import { karaokeProgress } from '../../../packages/client/src/lib/karaoke-progress';
import { lyricsAvailability } from '../../../packages/client/src/lib/lyrics-availability';
import { lyricsScript } from '../../../packages/client/src/lib/lyrics-script';
import { parseEnhancedLyrics } from '../../../packages/client/src/lib/parse-enhanced-lyrics';
import { parseSidecarLyrics } from '../../../packages/client/src/lib/parse-sidecar-lyrics';
import { planLyricsSave } from '../../../packages/client/src/lib/plan-lyrics-save';
import { romaniseLyrics } from '../../../packages/client/src/lib/romanise-lyrics';
import { serializeLyricsLrc } from '../../../packages/client/src/lib/serialize-lyrics-lrc';
import { shareLyricSnippet } from '../../../packages/client/src/lib/share-lyric-snippet';
import { sidecarLyricsName } from '../../../packages/client/src/lib/sidecar-lyrics-name';

const ENHANCED = [
  '[ti:Test Song]',
  '[ar:Tester]',
  '[offset:+500]',
  '[00:01.00]<00:01.00>Hello <00:01.50>brave <00:02.00>world',
  '[00:03.00][00:05.00]Repeated line',
  'plain tail',
].join('\n');

describe('music lyrics depth', () => {
  test('enhanced parse: metadata, offset, word tags, multi-stamp', () => {
    const parsed = parseEnhancedLyrics(ENHANCED);
    expect(parsed.metadata.ti).toBe('Test Song');
    expect(parsed.offsetMs).toBe(500);
    expect(parsed.synced).toBe(true);
    expect(parsed.wordSynced).toBe(true);
    expect(parsed.lines[0]?.atMs).toBe(1500);
    expect(parsed.lines[0]?.text).toBe('Hello brave world');
    expect(parsed.lines[0]?.words.map((w) => w.text)).toEqual(['Hello', 'brave', 'world']);
    expect(parsed.lines[0]?.words[1]?.atMs).toBe(2000);
    expect(parsed.lines.filter((l) => l.text === 'Repeated line').length).toBe(2);
    expect(parsed.plainLines).toEqual(['plain tail']);
    expect(parseEnhancedLyrics(null).lines).toEqual([]);
    expect(parseEnhancedLyrics('just words\nmore').plainLines.length).toBe(2);
  });

  test('karaoke progress tracks active word and fraction', () => {
    const line = parseEnhancedLyrics(ENHANCED).lines[0];
    if (!line) throw new Error('line missing');
    expect(karaokeProgress(line, 1600).wordIndex).toBe(0);
    expect(karaokeProgress(line, 2100).wordIndex).toBe(1);
    expect(karaokeProgress(line, 100).wordIndex).toBe(-1);
    const plain = { atMs: 1000, text: 'x', words: [] };
    expect(karaokeProgress(plain, 3000, 5000).fraction).toBe(0.5);
    expect(karaokeProgress(plain, 3000, 5000).wordSynced).toBe(false);
  });

  test('embedded extraction across tag shapes', () => {
    expect(extractEmbeddedLyrics({ USLT: 'eng\0Hello there' }).parsed.plainLines).toEqual([
      'Hello there',
    ]);
    const sylt = extractEmbeddedLyrics({ SYLT: '[00:01.00]Timed' });
    expect(sylt.field).toBe('SYLT');
    expect(sylt.parsed.synced).toBe(true);
    expect(extractEmbeddedLyrics({ '©lyr': { text: 'Apple lyric' } }).found).toBe(true);
    expect(extractEmbeddedLyrics({ TITLE: 'Nope' }).found).toBe(false);
    expect(extractEmbeddedLyrics(null).found).toBe(false);
  });

  test('sidecar naming and validation', () => {
    expect(sidecarLyricsName('Artist - Song.flac')).toBe('Artist - Song.lrc');
    expect(sidecarLyricsName('/music/Song.mp3')).toBe('Song.lrc');
    expect(parseSidecarLyrics('Song.lrc', '[00:01.00]Hi').ok).toBe(true);
    expect(parseSidecarLyrics('Song.lrc.txt', '[00:01.00]Hi').ok).toBe(false);
    expect(parseSidecarLyrics('Song.lrc', '   ').reason).toBe('empty-lyrics');
  });

  test('translation alignment by timestamp and by index', () => {
    const primary = parseEnhancedLyrics('[00:01.00]One\n[00:03.00]Two\n[00:09.00]Three');
    const translation = parseEnhancedLyrics('[00:01.20]Uno\n[00:03.10]Dos');
    const aligned = alignLyricsTranslation(primary, translation);
    expect(aligned.paired).toBe(2);
    expect(aligned.pairs[2]?.translation).toBeNull();
    expect(aligned.coverage).toBeCloseTo(2 / 3);
    const plain = alignLyricsTranslation(parseEnhancedLyrics('a\nb'), parseEnhancedLyrics('x'));
    expect(plain.pairs[1]?.translation).toBeNull();
  });

  test('romanisation: cyrillic, greek, diacritics, cjk honesty', () => {
    expect(romaniseLyrics('Привет').text).toBe('Privet');
    expect(romaniseLyrics('Αθήνα').script).toBe('greek');
    expect(romaniseLyrics('Žluťoučký').text).toBe('Zlutoucky');
    const cjk = romaniseLyrics('你好世界');
    expect(cjk.script).toBe('cjk');
    expect(cjk.changed).toBe(false);
    expect(lyricsScript('123 !!!')).toBe('none');
  });

  test('availability badge picks best source', () => {
    expect(lyricsAvailability({ synced: true, plain: true }).badge).toBe('synced');
    expect(lyricsAvailability({ sidecar: true }).source).toBe('sidecar');
    expect(lyricsAvailability({ embedded: true }).badge).toBe('plain');
    expect(lyricsAvailability({}).badge).toBe('none');
  });

  test('snippet card with credit and caps', () => {
    const lines = parseEnhancedLyrics(ENHANCED).lines;
    const snippet = shareLyricSnippet(
      lines,
      { fromIndex: 0, toIndex: 1 },
      { title: 'Test Song', artist: 'Tester' },
    );
    expect(snippet.ok).toBe(true);
    expect(snippet.card).toContain('Hello brave world');
    expect(snippet.card).toContain('Tester — Test Song');
    expect(shareLyricSnippet([], { fromIndex: 0, toIndex: 0 }, {}).ok).toBe(false);
  });

  test('save plan: sidecar, embedded, validation, round-trip', () => {
    const parsed = parseEnhancedLyrics(ENHANCED);
    const sidecar = planLyricsSave({
      target: 'sidecar',
      lines: parsed.lines,
      trackFileName: 'Song.flac',
      metadata: parsed.metadata,
    });
    expect(sidecar.ok).toBe(true);
    expect(sidecar.fileName).toBe('Song.lrc');
    const reparsed = parseEnhancedLyrics(sidecar.content);
    expect(reparsed.lines[0]?.words.length).toBe(3);
    const embedded = planLyricsSave({ target: 'embedded', plain: 'words' });
    expect(embedded.tagField).toBe('USLT');
    expect(planLyricsSave({ target: 'sidecar', lines: parsed.lines }).ok).toBe(false);
    expect(planLyricsSave({ target: 'embedded' }).problems).toContain('no-lyrics-content');
    const shuffled = [...parsed.lines].reverse();
    expect(planLyricsSave({ target: 'embedded', lines: shuffled }).problems).toContain(
      'timestamps-not-monotonic',
    );
    expect(serializeLyricsLrc([], {})).toBe('');
  });
});

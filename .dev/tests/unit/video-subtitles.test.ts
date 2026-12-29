import { describe, expect, test } from 'bun:test';
import {
  captionStatus,
  chooseSubtitleTrack,
  cuesToAss,
  cuesToSrt,
  cuesToVtt,
  decodeSubtitleBytes,
  detectSubtitleCharset,
  detectSubtitleFormat,
  editCue,
  mergeCues,
  mergeProviderCredentials,
  normalizeSubtitleStyle,
  openSubtitlesHash,
  parseSubtitleText,
  providerConfigStatus,
  rankAutoLoadCandidates,
  rankProviderResults,
  resolveProviderCredentials,
  shiftCues,
  splitCue,
  subtitleCueCss,
  subtitleDirection,
  validateCues,
} from '../../../packages/client/src/lib/video-subtitles';

describe('video subtitles formats', () => {
  test('parses SRT/VTT/ASS/SBV/MPL2/TTML/MicroDVD/SubViewer', () => {
    expect(
      parseSubtitleText('1\n00:00:01,000 --> 00:00:02,500\nAhoj <i>svet</i>\n', 'srt')[0],
    ).toEqual({
      startSec: 1,
      endSec: 2.5,
      text: 'Ahoj svet',
    });
    expect(
      parseSubtitleText('WEBVTT\n\n00:03.000 --> 00:04.000\nHello\n', 'vtt')[0]?.startSec,
    ).toBe(3);
    const ass =
      '[Script Info]\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,{\\pos(10,10)}Hi\\Nthere, friend\n';
    expect(parseSubtitleText(ass, 'ass')[0]?.text).toBe('Hi\nthere, friend');
    expect(parseSubtitleText('0:00:01.000,0:00:02.000\nSBV line\n', 'sbv')[0]?.text).toBe(
      'SBV line',
    );
    expect(parseSubtitleText('[10][25]MPL|line\n', 'mpl2')[0]).toEqual({
      startSec: 1,
      endSec: 2.5,
      text: 'MPL\nline',
    });
    const ttml =
      '<tt><body><div><p begin="00:00:01.000" end="00:00:02.000">TTML<br/>line</p></div></body></tt>';
    expect(parseSubtitleText(ttml, 'ttml')[0]?.text).toBe('TTML\nline');
    expect(parseSubtitleText('{25}{50}Micro|DVD\n', 'sub', { fps: 25 })[0]).toEqual({
      startSec: 1,
      endSec: 2,
      text: 'Micro\nDVD',
    });
    expect(parseSubtitleText('00:00:01.00,00:00:02.00\nSubViewer\n', 'sub')[0]?.text).toBe(
      'SubViewer',
    );
    expect(detectSubtitleFormat('x.ssa')).toBe('ass');
    expect(detectSubtitleFormat('x', '[Events]')).toBe('ass');
  });

  test('serialises SRT/VTT/ASS round-trip', () => {
    const cues = [{ startSec: 61.5, endSec: 63, text: 'One\nTwo' }];
    expect(parseSubtitleText(cuesToSrt(cues), 'srt')).toEqual(cues);
    expect(parseSubtitleText(cuesToVtt(cues), 'vtt')).toEqual(cues);
    expect(parseSubtitleText(cuesToAss(cues), 'ass')).toEqual(cues);
  });

  test('encoding detection: utf8, utf16, legacy windows-1250', () => {
    expect(detectSubtitleCharset(new TextEncoder().encode('Příliš žluťoučký'))).toBe('utf-8');
    const utf16 = new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0x68, 0x00]);
    expect(detectSubtitleCharset(utf16)).toBe('utf-16le');
    expect(decodeSubtitleBytes(utf16).text).toBe('Ah');
    // 0x9A is š in windows-1250, invalid standalone UTF-8.
    const legacy = new Uint8Array([0x9a, 0x65, 0x73, 0x74]);
    expect(detectSubtitleCharset(legacy)).toBe('windows-1250');
    expect(decodeSubtitleBytes(legacy).text).toBe('šest');
    expect(decodeSubtitleBytes(legacy, 'windows-1252').charset).toBe('windows-1252');
  });
});

describe('auto-load + track choice', () => {
  test('ranks filename/language/forced candidates', () => {
    const ranked = rankAutoLoadCandidates(
      'Movie.2024.mkv',
      [
        'Other.en.srt',
        'Movie.2024.en.forced.srt',
        'Movie.2024.cs.srt',
        'Movie.2024.srt',
        'Movie.2024.en.sdh.ass',
        'notes.txt',
      ],
      ['cs', 'en'],
    );
    expect(ranked.map((c) => c.name)).toEqual([
      'Movie.2024.cs.srt',
      'Movie.2024.en.sdh.ass',
      'Movie.2024.en.forced.srt',
      'Movie.2024.srt',
    ]);
    expect(ranked[1]?.sdh).toBe(true);
    expect(ranked[2]?.forced).toBe(true);
  });

  test('forced/SDH/language preferences, wrong language never auto', () => {
    const tracks = [
      { index: 1, codec: 'subrip', language: 'en', title: null, isDefault: true, isForced: false },
      {
        index: 2,
        codec: 'subrip',
        language: 'cs',
        title: 'SDH',
        isDefault: false,
        isForced: false,
      },
      {
        index: 3,
        codec: 'subrip',
        language: 'cs',
        title: 'Forced',
        isDefault: false,
        isForced: true,
      },
      {
        index: 4,
        codec: 'hdmv_pgs_subtitle',
        language: 'cs',
        title: null,
        isDefault: false,
        isForced: false,
        bitmap: true,
      },
    ];
    const base = { languages: ['cs'], preferForced: false, preferSdh: false, skipBitmap: true };
    expect(chooseSubtitleTrack(tracks, base)?.index).toBe(2);
    expect(chooseSubtitleTrack(tracks, { ...base, preferForced: true })?.index).toBe(3);
    expect(chooseSubtitleTrack(tracks, { ...base, languages: ['de'] })).toBeNull();
  });
});

describe('style, editor, provider', () => {
  test('style normalisation + cue CSS + direction', () => {
    const style = normalizeSubtitleStyle({
      fontSizePercent: 999,
      color: 'red',
      bottomOffsetPercent: -5,
    });
    expect(style.fontSizePercent).toBe(300);
    expect(style.color).toBe('#ffffff');
    expect(style.bottomOffsetPercent).toBe(0);
    expect(subtitleCueCss('video.x', style)).toContain('video.x::cue');
    expect(subtitleDirection('ar')).toBe('rtl');
    expect(subtitleDirection('cs')).toBe('ltr');
  });

  test('editor shift/split/merge/edit/validate', () => {
    const cues = [
      { startSec: 1, endSec: 5, text: 'one two three four' },
      { startSec: 4.5, endSec: 6, text: 'overlap' },
    ];
    expect(shiftCues(cues, -2)[0]?.startSec).toBe(0);
    const split = splitCue(cues, 0, 3);
    expect(split).toHaveLength(3);
    expect(split[0]?.text).toBe('one two');
    expect(mergeCues(split, 0)[0]?.text).toBe('one two\nthree four');
    expect(editCue(cues, 0, { endSec: 0 })[0]?.endSec).toBe(1.1);
    expect(validateCues(cues).some((i) => i.message.includes('overlaps'))).toBe(true);
  });

  test('opensubtitles hash + ranking + caption status', () => {
    const head = new Uint8Array(65536);
    head[0] = 1;
    expect(openSubtitlesHash(1000, head, new Uint8Array(65536))).toBe(
      (1001).toString(16).padStart(16, '0'),
    );
    const ranked = rankProviderResults(
      [
        {
          fileId: 1,
          language: 'en',
          release: 'a',
          downloads: 99999,
          rating: 10,
          hearingImpaired: false,
          foreignPartsOnly: false,
          hashMatch: false,
        },
        {
          fileId: 2,
          language: 'cs',
          release: 'b',
          downloads: 3,
          rating: 5,
          hearingImpaired: false,
          foreignPartsOnly: false,
          hashMatch: true,
        },
      ],
      ['cs'],
    );
    expect(ranked[0]?.fileId).toBe(2);
    const status = captionStatus([
      { index: 0, kind: 'video', codec: 'eia_608' },
      { index: 1, kind: 'subtitle', codec: 'dvb_teletext' },
      { index: 2, kind: 'attachment', codec: 'ttf', title: 'Font.ttf' },
    ]);
    expect(status.cea608).toBe(true);
    expect(status.teletext).toBe(true);
    expect(status.embeddedFonts).toHaveLength(1);
  });

  test('provider credentials: user setting wins, env fallback, status carries no secret', () => {
    const env = { apiKey: 'env-key', username: 'env-user', password: 'env-pass' };
    // Nothing anywhere: honest unconfigured state.
    expect(providerConfigStatus(null, null)).toEqual({
      searchConfigured: false,
      downloadConfigured: false,
      apiKeySource: null,
      accountSource: null,
      userConfigured: false,
    });
    // Env-only deployment still works (server fallback).
    expect(providerConfigStatus(null, env)).toEqual({
      searchConfigured: true,
      downloadConfigured: true,
      apiKeySource: 'server-env',
      accountSource: 'server-env',
      userConfigured: false,
    });
    // User key only: search ready, download honestly not.
    const userKey = providerConfigStatus({ apiKey: ' user-key ' }, null);
    expect(userKey.searchConfigured).toBe(true);
    expect(userKey.downloadConfigured).toBe(false);
    expect(userKey.apiKeySource).toBe('user');
    // Per-field precedence: user key beats env key, env account fills in.
    const resolved = resolveProviderCredentials({ apiKey: 'user-key' }, env);
    expect(resolved.apiKey).toBe('user-key');
    expect(resolved.username).toBe('env-user');
    expect(resolved.status.downloadConfigured).toBe(true);
    // Status never leaks a secret value.
    const statusJson = JSON.stringify(
      providerConfigStatus({ apiKey: 's3cret-key', username: 'u', password: 's3cret-pass' }, env),
    );
    expect(statusJson).not.toContain('s3cret');
    expect(statusJson).not.toContain('env-key');
  });

  test('provider credential merge: undefined keeps, empty clears, value sets', () => {
    const saved = { apiKey: 'k1', username: 'u1', password: 'p1' };
    expect(mergeProviderCredentials(saved, {})).toEqual(saved);
    expect(mergeProviderCredentials(saved, { apiKey: ' k2 ' })).toEqual({ ...saved, apiKey: 'k2' });
    expect(mergeProviderCredentials(saved, { password: '' })).toEqual({ ...saved, password: null });
    expect(mergeProviderCredentials(null, { username: '  ' })).toEqual({
      apiKey: null,
      username: null,
      password: null,
    });
    // Password whitespace is significant and preserved.
    expect(mergeProviderCredentials(null, { password: ' p ' }).password).toBe(' p ');
  });
});

import { describe, expect, test } from 'bun:test';
import {
  buildMusicOmnibarSuggestions,
  formatNowPlaying,
  getMusicNowPlaying,
  MUSIC_COMMANDS,
  musicContextBody,
  musicShellHandlerMounted,
  nextRepeatMode,
  parseMusicOmnibarCommand,
  publishMusicNowPlaying,
  registerMusicShellHandler,
  runMusicShellCommand,
  subscribeMusicNowPlaying,
} from '@/lib/music-shell';

const tracks = [
  { id: 1, title: 'Co Ty Oči??', artist: 'Yzomandias', album: 'J. Eden' },
  { id: 2, title: 'Oči dokořán', artist: 'Někdo', album: null },
  { id: 3, title: 'Blue Eyes', artist: 'Oči Band', album: 'First' },
];

describe('music shell integration', () => {
  test('command catalogue ids/bindings are unique', () => {
    expect(new Set(MUSIC_COMMANDS.map((c) => c.id)).size).toBe(MUSIC_COMMANDS.length);
    expect(new Set(MUSIC_COMMANDS.map((c) => c.defaultBinding)).size).toBe(MUSIC_COMMANDS.length);
    expect(MUSIC_COMMANDS.every((c) => c.id.startsWith('music.'))).toBe(true);
  });

  test('omnibar verbs EN/CS/SK, folded', () => {
    expect(parseMusicOmnibarCommand('pause')).toBe('toggle');
    expect(parseMusicOmnibarCommand('Další')).toBe('next');
    expect(parseMusicOmnibarCommand('ďalšia')).toBe('next');
    expect(parseMusicOmnibarCommand('náhodne')).toBe('shuffle');
    expect(parseMusicOmnibarCommand('yzomandias')).toBeNull();
  });

  test('omnibar suggestions rank title > artist, fold diacritics', () => {
    const results = buildMusicOmnibarSuggestions(tracks, 'oci');
    expect(results.map((r) => r.trackId)).toEqual([2, 1, 3]);
    expect(buildMusicOmnibarSuggestions(tracks, 'next')[0]?.command).toBe('next');
    expect(buildMusicOmnibarSuggestions(tracks, '')).toEqual([]);
  });

  test('now-playing format + repeat cycle', () => {
    expect(formatNowPlaying(null)).toBe('');
    expect(nextRepeatMode('off')).toBe('all');
    expect(nextRepeatMode('all')).toBe('one');
    expect(nextRepeatMode('one')).toBe('off');
  });

  test('context body carries track + capped queue', () => {
    const { label, body } = musicContextBody({
      title: 'Song',
      artist: 'Artist',
      album: 'Album',
      contextLabel: 'Favourites',
      queue: [
        { title: 'Song', artist: 'Artist' },
        { title: 'Two', artist: 'B' },
      ],
    });
    expect(label).toBe('Music: Song');
    expect(body).toContain('Artist — Song');
    expect(body).toContain('2. B — Two');
  });

  test('store publish/subscribe + handler dispatch', () => {
    let seen = 0;
    const unsubscribe = subscribeMusicNowPlaying(() => {
      seen += 1;
    });
    publishMusicNowPlaying({
      title: 'T',
      artist: 'A',
      album: '',
      playing: true,
      shuffle: false,
      repeat: 'off',
      queueLength: 1,
      queueIndex: 0,
      contextLabel: '',
    });
    expect(getMusicNowPlaying()?.title).toBe('T');
    expect(seen).toBe(1);
    // identical snapshot does not re-emit
    publishMusicNowPlaying(getMusicNowPlaying());
    expect(seen).toBe(1);
    publishMusicNowPlaying(null);
    unsubscribe();

    expect(runMusicShellCommand('toggle')).toBe(false);
    const commands: string[] = [];
    const unregister = registerMusicShellHandler((c) => commands.push(c));
    expect(musicShellHandlerMounted()).toBe(true);
    expect(runMusicShellCommand('next')).toBe(true);
    expect(commands).toEqual(['next']);
    unregister();
    expect(musicShellHandlerMounted()).toBe(false);
  });
});

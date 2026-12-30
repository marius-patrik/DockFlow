import { describe, expect, test } from 'bun:test';
import { buildMusicOmnibarSuggestions } from '@/lib/build-music-omnibar-suggestions';
import { formatNowPlaying } from '@/lib/format-now-playing';
import { getMusicNowPlaying } from '@/lib/get-music-now-playing';
import { isMusicAudioPath } from '@/lib/is-music-audio-path';
import { musicContextBody } from '@/lib/music-context-body';
import { musicPlaybackPending } from '@/lib/music-playback-pending';
import { MUSIC_COMMANDS } from '@/lib/music-shell';
import { musicShellHandlerMounted } from '@/lib/music-shell-handler-mounted';
import { musicTargetActionIds } from '@/lib/music-target-action-ids';
import { musicTargetFromPayload } from '@/lib/music-target-from-payload';
import { musicTargetKey } from '@/lib/music-target-key';
import { musicTargetPayload } from '@/lib/music-target-payload';
import { nextRepeatMode } from '@/lib/next-repeat-mode';
import { parseMusicOmnibarCommand } from '@/lib/parse-music-omnibar-command';
import { publishMusicNowPlaying } from '@/lib/publish-music-now-playing';
import { registerMusicPlaybackHandler } from '@/lib/register-music-playback-handler';
import { registerMusicShellHandler } from '@/lib/register-music-shell-handler';
import { requestMusicPlayback } from '@/lib/request-music-playback';
import { runMusicShellCommand } from '@/lib/run-music-shell-command';
import { subscribeMusicNowPlaying } from '@/lib/subscribe-music-now-playing';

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

  test('audio path detection for Explorer open-with', () => {
    expect(isMusicAudioPath('a/b/song.FLAC')).toBe(true);
    expect(isMusicAudioPath('song.mp3')).toBe(true);
    expect(isMusicAudioPath('notes.md')).toBe(false);
    expect(isMusicAudioPath('mp3')).toBe(false);
  });

  test('target action catalogue per kind', () => {
    const track = { kind: 'track' as const, id: '7', label: 'Song', trackIds: [7] };
    expect(musicTargetActionIds(track)).toContain('music.target.remove');
    expect(musicTargetActionIds(track)).toContain('music.target.favourite');
    const album = { kind: 'album' as const, id: 'a', label: 'Album', trackIds: [1, 2] };
    expect(musicTargetActionIds(album)).toEqual([
      'music.target.play',
      'music.target.play-next',
      'music.target.add-to-queue',
      'music.target.send-to-agent',
    ]);
    expect(musicTargetActionIds({ ...album, trackIds: [] })).toEqual([]);
    expect(musicTargetKey(track)).toBe('music-track:7');
  });

  test('target payload round-trip + junk rejection', () => {
    const target = { kind: 'artist' as const, id: 'yz', label: 'Yzomandias', trackIds: [3, 1] };
    expect(musicTargetFromPayload('artist', musicTargetPayload(target))).toEqual(target);
    expect(musicTargetFromPayload('track', { id: 'x', 'track-ids': 'a,,0,-2' })).toBeNull();
    expect(musicTargetFromPayload('track', {})).toBeNull();
  });

  test('playback request queues until panel registers, then drains once', () => {
    requestMusicPlayback({ trackIds: [], label: 'empty' });
    expect(musicPlaybackPending()).toBe(false);
    requestMusicPlayback({ trackIds: [5, 6], label: 'Album' });
    expect(musicPlaybackPending()).toBe(true);
    const seen: unknown[] = [];
    const unregister = registerMusicPlaybackHandler((r) => seen.push(r));
    expect(seen).toEqual([{ trackIds: [5, 6], label: 'Album' }]);
    expect(musicPlaybackPending()).toBe(false);
    requestMusicPlayback({ trackIds: [9], label: 'Song' });
    expect(seen).toHaveLength(2);
    unregister();
  });
});

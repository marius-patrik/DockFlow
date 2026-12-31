import { describe, expect, test } from 'bun:test';
import { audioFocusActions } from '../../../packages/client/src/lib/audio-focus-actions';
import { duckedVolume } from '../../../packages/client/src/lib/ducked-volume';
import { exportVideoState } from '../../../packages/client/src/lib/export-video-state';
import { importVideoState } from '../../../packages/client/src/lib/import-video-state';
import { normalizeSnapshot } from '../../../packages/client/src/lib/normalize-snapshot';
import { recoverSession } from '../../../packages/client/src/lib/recover-session';
import { sleepTimerPlan } from '../../../packages/client/src/lib/sleep-timer-plan';
import { stateKeyFor } from '../../../packages/client/src/lib/state-key-for';
import { stripCredentials } from '../../../packages/client/src/lib/strip-credentials';
import { upsertFileState } from '../../../packages/client/src/lib/upsert-file-state';
import { wakeStatus } from '../../../packages/client/src/lib/wake-status';

describe('video session/state (§37)', () => {
  test('snapshot normalises junk, strips credentials, dedupes ids', () => {
    const snap = normalizeSnapshot({
      savedAt: 1000,
      players: [
        {
          id: 'a',
          source: 'https://user:pass@host/movie.mkv',
          positionSec: 50,
          durationSec: 40,
          playing: true,
        },
        { id: 'a', source: '/films/movie.mkv', rate: 99, volume: 9 },
        { source: '' },
        'junk',
      ],
    });
    expect(snap.players).toHaveLength(2);
    expect(snap.players[0]!.source).toBe('https://host/movie.mkv');
    expect(snap.players[0]!.positionSec).toBe(40);
    expect(snap.players[1]!.id).toBe('a-2');
    expect(snap.players[1]!.rate).toBe(8);
  });

  test('state key ignores credentials, differs per source', () => {
    expect(stateKeyFor('https://u:p@h/a.mkv')).toBe(stateKeyFor('https://h/a.mkv'));
    expect([stateKeyFor('/a.mkv'), stateKeyFor('/b.mkv')]).toEqual(['v74f773b9', 'v191b8ee0']);
    expect(stripCredentials('smb://user@nas/share')).toBe('smb://nas/share');
  });

  test('signed/token parameters never survive snapshot, export or state key (row 62)', () => {
    expect(
      stripCredentials(
        'https://u:p@h/a.mkv?token=abc&quality=hd&X-Amz-Signature=zzz#t=30&access_token=q',
      ),
    ).toBe('https://h/a.mkv?quality=hd#t=30');
    expect(stripCredentials('https://h/a.mkv?a=1;token=x;b=2')).toBe('https://h/a.mkv?a=1%3Bb%3D2');
    expect(stripCredentials('/a.mkv?api_key=k&b=1')).toBe('/a.mkv?b=1');
    // Credential-free sources stay byte-identical (no normalisation).
    expect(stripCredentials('https://h/a.mkv?quality=hd')).toBe('https://h/a.mkv?quality=hd');
    // A rotating signature is the same source for per-file state.
    expect(stateKeyFor('https://h/a?X-Amz-Signature=1')).toBe(
      stateKeyFor('https://h/a?X-Amz-Signature=2'),
    );
    const exported = exportVideoState({
      session: {
        players: [{ source: 'https://h/a?token=x', queue: ['https://h/b?sig=y&v=1'] }],
      },
      now: 1,
    });
    expect(exported.session.players[0]?.source).toBe('https://h/a');
    expect(exported.session.players[0]?.queue).toEqual(['https://h/b?v=1']);
    expect(exported).toEqual({
      version: 1,
      exportedAt: 1,
      session: {
        version: 1,
        savedAt: 0,
        players: [
          {
            id: 'player-1',
            source: 'https://h/a',
            positionSec: 0,
            durationSec: 0,
            rate: 1,
            volume: 1,
            audioTrack: -1,
            subtitleTrack: -1,
            queue: ['https://h/b?v=1'],
            queueIndex: 0,
            playing: false,
          },
        ],
      },
      fileStates: {},
      preferences: {},
    });
  });

  test('recovery restores paused, reports age/stale/wasPlaying', () => {
    const plan = recoverSession(
      {
        savedAt: 1000,
        players: [{ source: '/a.mkv', playing: true, queue: ['/a.mkv', '/b.mkv'], queueIndex: 1 }],
      },
      1000 + 8 * 24 * 3600 * 1000,
    );
    expect(plan.players[0]!.playing).toBe(false);
    expect(plan.players[0]!.queue).toHaveLength(2);
    expect(plan.stale).toBe(true);
    expect(plan.wasPlaying).toHaveLength(1);
  });

  test('per-file state upsert + bookmarks sorted/deduped', () => {
    const states = upsertFileState({}, '/a.mkv', { positionSec: 12, bookmarks: [30, 5, 30] }, 100);
    const key = stateKeyFor('/a.mkv');
    expect(states[key]!.positionSec).toBe(12);
    expect(states[key]!.bookmarks).toEqual([5, 30]);
    const next = upsertFileState(states, '/a.mkv', { rate: 1.5 }, 200);
    expect(next[key]!.positionSec).toBe(12);
    expect(next[key]!.rate).toBe(1.5);
  });

  test('audio focus policies + exceptions, ducking maths', () => {
    const players = normalizeSnapshot({
      players: [
        { id: 'new', source: '/a', playing: true },
        { id: 'old', source: '/b', playing: true },
        { id: 'keep', source: '/c', playing: true },
        { id: 'idle', source: '/d', playing: false },
      ],
    }).players;
    expect(audioFocusActions(players, 'new', 'pause-others', ['keep'])).toEqual([
      { playerId: 'old', action: 'pause' },
      { playerId: 'keep', action: 'keep' },
    ]);
    expect(audioFocusActions(players, 'new', 'duck-others')[0]!.action).toBe('duck');
    expect(audioFocusActions(players, 'new', 'allow-all')[0]!.action).toBe('keep');
    expect(duckedVolume(0.8, 0.25, true)).toBe(0.2);
    expect(duckedVolume(0.8, 0.25, false)).toBe(0.8);
  });

  test('sleep timer modes + wake status', () => {
    expect(sleepTimerPlan({ mode: 'minutes', minutes: 15 }).fireInSec).toBe(900);
    expect(
      sleepTimerPlan({ mode: 'end-of-item', positionSec: 100, durationSec: 400, rate: 2 })
        .fireInSec,
    ).toBe(150);
    expect(
      sleepTimerPlan({ mode: 'end-of-chapter', positionSec: 100, chapterEndsSec: [50, 260, 900] })
        .fireInSec,
    ).toBe(160);
    expect(sleepTimerPlan({ mode: 'end-of-item' }).fireInSec).toBeNull();
    expect(wakeStatus(1000, 500)).toBe('pending');
    expect(wakeStatus(1000, 2000)).toBe('due');
    expect(wakeStatus(1000, 1000 + 2 * 3600 * 1000)).toBe('missed');
    expect(wakeStatus(0, 1000)).toBe('none');
  });

  test('export/import round-trip strips credentials, rejects junk', () => {
    const exported = exportVideoState({
      session: { players: [{ source: 'https://u:p@h/a.mkv', positionSec: 3 }] },
      preferences: { focusPolicy: 'duck-others' },
      now: 42,
    });
    const round = importVideoState(JSON.stringify(exported));
    expect(round.ok).toBe(true);
    expect(round.state!.session.players[0]!.source).toBe('https://h/a.mkv');
    expect(importVideoState('nope').ok).toBe(false);
    expect(importVideoState('{"version":2}').ok).toBe(false);
  });
});

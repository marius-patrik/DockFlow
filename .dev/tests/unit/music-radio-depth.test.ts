import { describe, expect, test } from 'bun:test';
import type { RadioCandidate } from '@dockflow/plugin-music/functions/music-radio-depth';
import { buildRadioQueue } from '../../../packages/client/src/lib/build-radio-queue';
import { matchNowPlayingArtwork } from '../../../packages/client/src/lib/match-now-playing-artwork';
import { planStreamRecording } from '../../../packages/client/src/lib/plan-stream-recording';

const t = (
  id: number,
  artist: string,
  genre = 'rock',
  bpm = 120,
  energy = 0.7,
): RadioCandidate => ({
  id,
  title: `T${id}`,
  artist,
  genre,
  bpm,
  energy,
  rating: 0,
  favourite: false,
  artworkUrl: `https://x/${id}.jpg`,
});
describe('music radio depth', () => {
  test('artist radio puts seed artist first, spaces repeats', () => {
    const q = buildRadioQueue(
      [t(1, 'A'), t(2, 'A'), t(3, 'A'), t(4, 'B'), t(5, 'C'), t(6, 'D')],
      'artist',
      'a',
      { limit: 6 },
    );
    expect(q[0]?.artist).toBe('A');
    expect(q.filter((p) => p.artist === 'A').length).toBe(3);
    expect(q.slice(0, 4).filter((p) => p.artist === 'A').length).toBeLessThan(3);
  });
  test('genre and mood scoring, deterministic, exclude refill', () => {
    const all = [
      t(1, 'A', 'jazz', 80, 0.3),
      t(2, 'B', 'rock', 140, 0.9),
      t(3, 'C', 'jazz', 85, 0.35),
    ];
    expect(buildRadioQueue(all, 'genre', 'jazz')[0]?.genre).toBe('jazz');
    expect(buildRadioQueue(all, 'mood', 'sleep')[0]?.id).toBe(1);
    const a = buildRadioQueue(all, 'mood', 'focus');
    const b = buildRadioQueue(all, 'mood', 'focus');
    expect(a.map((p) => p.id)).toEqual(b.map((p) => p.id));
    expect(
      buildRadioQueue(all, 'genre', 'jazz', { excludeIds: [1, 3] }).every((p) => p.id === 2),
    ).toBe(true);
  });
  test('song radio seed first', () => {
    const seed = t(9, 'Seed', 'pop', 100, 0.5);
    expect(buildRadioQueue([t(1, 'X'), seed], 'song', 'T9', { seedTrack: seed })[0]?.id).toBe(9);
  });
  test('artwork match and recording plan', () => {
    expect(matchNowPlayingArtwork('A', 'T1', [t(1, 'A')])?.id).toBe(1);
    expect(matchNowPlayingArtwork('Z', 'Nope', [t(1, 'A')])).toBeNull();
    const plan = planStreamRecording({
      stationName: 'S',
      streamUrl: 'https://x/stream',
      startsAt: '2026-12-28T10:00:00Z',
      durationMin: 60,
    });
    expect(plan.ok).toBe(true);
    expect(plan.estimatedMb).toBeGreaterThan(50);
    expect(
      planStreamRecording({
        stationName: 'S',
        streamUrl: 'https://u:p@x/s',
        startsAt: 'bad',
        durationMin: 5,
      }).ok,
    ).toBe(false);
  });
});

import { describe, expect, test } from 'bun:test';
import type {
  MixHistoryLike,
  MixTrackLike,
} from '@dockflow/plugin-music/functions/music-dynamic-mixes';
import { daySeed } from '../../../packages/client/src/lib/day-seed';
import { dynamicMixCatalogue } from '../../../packages/client/src/lib/dynamic-mix-catalogue';
import { generateDynamicMix } from '../../../packages/client/src/lib/generate-dynamic-mix';
import { generateDynamicMixes } from '../../../packages/client/src/lib/generate-dynamic-mixes';
import { tasteProfile } from '../../../packages/client/src/lib/taste-profile';
import { weekSeed } from '../../../packages/client/src/lib/week-seed';

const NOW = Date.parse('2026-12-27T12:00:00Z');
const DAY = 86_400_000;

let nextId = 1;
function track(patch: Partial<MixTrackLike> = {}): MixTrackLike {
  const id = nextId++;
  return {
    id,
    title: `Song ${id}`,
    artist: 'Yzomandias',
    album: 'Album',
    durationMs: 180_000,
    artworkUrl: null,
    residency: 'server',
    format: 'flac',
    sizeBytes: 10_000_000,
    favourite: false,
    genre: 'Hip hop',
    year: 2020,
    rating: 0,
    bpm: 90,
    energy: 0.5,
    danceability: 0.6,
    valence: 0.5,
    plays: 0,
    createdAt: new Date(NOW - 10 * DAY),
    ...patch,
  };
}

function history(trackId: number, daysAgo: number, times = 1): MixHistoryLike[] {
  return Array.from({ length: times }, (_, i) => ({
    trackId,
    playedAt: new Date(NOW - daysAgo * DAY - i * 1000),
  }));
}

describe('dynamic mixes', () => {
  test('seeds: day and ISO week are stable and well-formed', () => {
    expect(daySeed(NOW)).toBe('2026-12-27');
    expect(weekSeed(NOW)).toMatch(/^2026-W\d{2}$/);
    expect(weekSeed(NOW)).toBe(weekSeed(NOW - DAY));
    expect(dynamicMixCatalogue()).toHaveLength(10);
  });

  test('daily/weekly deterministic, affinity-ranked, artist-spaced', () => {
    const loved = Array.from({ length: 6 }, () => track({ plays: 20, favourite: true }));
    const other = Array.from({ length: 20 }, (_, i) =>
      track({ artist: `Other ${i}`, genre: 'Jazz', plays: 0 }),
    );
    const tracks = [...loved, ...other];
    const hist = loved.flatMap((entry) => history(entry.id, 2, 5));
    const a = generateDynamicMix('daily', tracks, hist, { now: NOW, limit: 10 });
    const b = generateDynamicMix('daily', tracks, hist, { now: NOW, limit: 10 });
    expect(a.trackIds).toEqual(b.trackIds);
    expect(a.generatedFor).toBe('2026-12-27');
    expect(a.trackIds.some((id) => loved.some((entry) => entry.id === id))).toBe(true);
    const weekly = generateDynamicMix('weekly', tracks, hist, { now: NOW, limit: 10 });
    expect(weekly.generatedFor).toMatch(/W\d{2}$/);
    expect(weekly.trackIds.length).toBe(10);
  });

  test('on-repeat and repeat-rewind windows', () => {
    const hot = track({ plays: 30 });
    const old = track({ artist: 'Old Favourite', plays: 40 });
    const tracks = [hot, old, track({ artist: 'Never' })];
    const hist = [...history(hot.id, 1, 6), ...history(old.id, 90, 8)];
    expect(generateDynamicMix('onRepeat', tracks, hist, { now: NOW }).trackIds).toEqual([hot.id]);
    const rewind = generateDynamicMix('repeatRewind', tracks, hist, { now: NOW });
    expect(rewind.trackIds).toEqual([old.id]);
    expect(rewind.reasons[old.id]).toContain('quiet since');
  });

  test('discover: unplayed similar + external candidates ranked', () => {
    const played = track({ plays: 50 });
    const unplayedSame = track({ plays: 0 });
    const unplayedOther = track({ artist: 'Stranger', genre: 'Metal', plays: 0 });
    const mix = generateDynamicMix(
      'discover',
      [played, unplayedSame, unplayedOther],
      history(played.id, 1, 10),
      {
        now: NOW,
        externalCandidates: [
          { title: 'New', artist: 'Yzomandias', source: 'Jamendo', ref: 'j1' },
          { title: 'Far', artist: 'Stranger', source: 'Jamendo', ref: 'j2' },
        ],
      },
    );
    expect(mix.trackIds.filter((id) => id === played.id)).toEqual([]);
    expect(mix.trackIds[0]).toBe(unplayedSame.id);
    expect(mix.external[0]!.ref).toBe('j1');
  });

  test('release radar: followed only, newest first, external filtered', () => {
    const recent = track({ createdAt: new Date(NOW - DAY), year: 2026 });
    const older = track({ createdAt: new Date(NOW - 100 * DAY), year: 2024 });
    const unfollowed = track({ artist: 'Nobody', createdAt: new Date(NOW) });
    const mix = generateDynamicMix('releaseRadar', [older, recent, unfollowed], [], {
      now: NOW,
      followedArtists: ['yzomandias'],
      externalCandidates: [
        { title: 'Drop', artist: 'Yzomandias', year: 2026, source: 'MusicBrainz', ref: 'm1' },
        { title: 'Nope', artist: 'Nobody', year: 2026, source: 'MusicBrainz', ref: 'm2' },
      ],
    });
    expect(mix.trackIds).toEqual([recent.id, older.id]);
    expect(mix.external.map((entry) => entry.ref)).toEqual(['m1']);
  });

  test('blend: shared first, fair alternation, reasons name the side', () => {
    const shared = Array.from({ length: 3 }, () => track({ plays: 10 }));
    const mine = Array.from({ length: 3 }, () => track({ artist: 'Mine Only', plays: 10 }));
    const theirs = Array.from({ length: 3 }, () => track({ artist: 'Their Only', plays: 0 }));
    const tracks = [...shared, ...mine, ...theirs];
    const hist = [...shared, ...mine].flatMap((entry) => history(entry.id, 3, 4));
    const mix = generateDynamicMix('blend', tracks, hist, {
      now: NOW,
      limit: 9,
      blendArtists: ['Yzomandias', 'Their Only'],
    });
    expect(mix.trackIds.length).toBe(9);
    expect(mix.trackIds.some((id) => theirs.some((entry) => entry.id === id))).toBe(true);
    expect(Object.values(mix.reasons).some((reason) => reason.includes('both'))).toBe(true);
    expect(Object.values(mix.reasons).some((reason) => reason.includes('their taste'))).toBe(true);
  });

  test('time capsule picks decade, mood uses features with genre fallback', () => {
    const nineties = Array.from({ length: 4 }, () => track({ year: 1994, plays: 5 }));
    const recent = Array.from({ length: 4 }, () => track({ year: 2024, plays: 1 }));
    const capsule = generateDynamicMix('timeCapsule', [...nineties, ...recent], [], {
      now: NOW,
      decade: 1990,
    });
    expect(capsule.title).toContain('1990s');
    expect(capsule.trackIds.every((id) => nineties.some((entry) => entry.id === id))).toBe(true);

    const workout = track({ bpm: 150, energy: 0.9, danceability: 0.8, valence: 0.7 });
    const sleepy = track({
      artist: 'Sleepy',
      bpm: 60,
      energy: 0.1,
      danceability: 0.2,
      valence: 0.4,
    });
    const unanalysed = track({
      artist: 'Gym',
      genre: 'Dance',
      bpm: null,
      energy: null,
      danceability: null,
      valence: null,
    });
    const mood = generateDynamicMix('mood', [sleepy, workout, unanalysed], [], {
      now: NOW,
      mood: 'workout',
    });
    expect(mood.trackIds[0]).toBe(workout.id);
    expect(mood.reasons[unanalysed.id]).toContain('genre');
  });

  test('smart shuffle seeds first and spaces artists; all mixes generate', () => {
    const seed = track({ plays: 99, bpm: 120, musicalKey: '8A' });
    const similar = Array.from({ length: 5 }, () => track({ bpm: 122, musicalKey: '8A' }));
    const far = Array.from({ length: 5 }, (_, i) =>
      track({ artist: `Far ${i}`, genre: 'Classical', bpm: 70 }),
    );
    const tracks = [seed, ...similar, ...far];
    const mix = generateDynamicMix('smartShuffle', tracks, [], {
      now: NOW,
      seedTrackId: seed.id,
      limit: 8,
    });
    expect(mix.trackIds[0]).toBe(seed.id);
    expect(Object.values(mix.reasons).some((r) => r.includes('same artist'))).toBe(true);
    const all = generateDynamicMixes(tracks, history(seed.id, 1, 3), {
      now: NOW,
      followedArtists: ['Yzomandias'],
      blendArtists: ['Far 1'],
    });
    expect(all).toHaveLength(10);
    expect(tasteProfile(tracks, history(seed.id, 1, 3), NOW).artists[0]!.artist).toBe('Yzomandias');
  });
});

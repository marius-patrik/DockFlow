import {
  DAY_MS,
  type DynamicMix,
  type DynamicMixKind,
  type MixHistoryLike,
  type MixOptions,
  type MixTrackLike,
  MOOD_TARGETS,
  type Scored,
} from '@dockflow/plugin-music/functions/music-dynamic-mixes';
import { daySeed } from './day-seed';
import { foldLibraryText } from './fold-library-text';
import { mixHash } from './mix-hash';
import { affinityScores } from './music-dynamic-mixes-affinity-scores';
import { finish } from './music-dynamic-mixes-finish';
import { inRange } from './music-dynamic-mixes-in-range';
import { pick } from './music-dynamic-mixes-pick';
import { playsInWindow } from './music-dynamic-mixes-plays-in-window';
import { timeMs } from './music-dynamic-mixes-time-ms';
import { tasteProfile } from './taste-profile';
import { weekSeed } from './week-seed';

export function generateDynamicMix(
  kind: DynamicMixKind,
  tracks: readonly MixTrackLike[],
  history: readonly MixHistoryLike[],
  options: MixOptions = {},
): DynamicMix {
  const now = options.now ?? Date.now();
  const limit = Math.max(1, Math.min(100, options.limit ?? 25));
  const day = daySeed(now);
  const week = weekSeed(now);
  const baseSeed = options.seed?.trim() || '';
  const seedFor = (period: string) => (baseSeed ? `${baseSeed}:${period}` : period);

  switch (kind) {
    case 'daily':
      return finish(
        kind,
        'Daily Mix',
        `Generated for ${day} from your recent listening`,
        seedFor(day),
        day,
        pick(affinityScores(tracks, history, now, seedFor(day), false), limit),
      );
    case 'weekly':
      return finish(
        kind,
        'Weekly Mix',
        `Deeper cuts for ${week}`,
        seedFor(week),
        week,
        pick(affinityScores(tracks, history, now, seedFor(week), true), limit),
      );
    case 'onRepeat': {
      const recent = playsInWindow(history, now, 14, 0);
      const scored = tracks
        .filter((track) => (recent.get(track.id) ?? 0) > 0)
        .map((track) => ({
          track,
          score: (recent.get(track.id) ?? 0) + mixHash(seedFor(day), String(track.id)) * 0.4,
          reason: `Played ${recent.get(track.id)}× in the last 14 days`,
        }));
      return finish(
        kind,
        'On Repeat',
        'Your heaviest rotation right now',
        seedFor(day),
        day,
        pick(scored, limit),
      );
    }
    case 'repeatRewind': {
      const past = playsInWindow(history, now, 180, 30);
      const recent = playsInWindow(history, now, 30, 0);
      const scored = tracks
        .filter((track) => (past.get(track.id) ?? 0) >= 2 && (recent.get(track.id) ?? 0) === 0)
        .map((track) => ({
          track,
          score: (past.get(track.id) ?? 0) + mixHash(seedFor(week), String(track.id)) * 0.4,
          reason: `Heavy rotation a while ago (${past.get(track.id)} plays), quiet since`,
        }));
      return finish(
        kind,
        'Repeat Rewind',
        'Old favourites you have not played lately',
        seedFor(week),
        week,
        pick(scored, limit),
      );
    }
    case 'discover': {
      const profile = tasteProfile(tracks, history, now);
      const topArtists = new Set(
        profile.artists.slice(0, 15).map((row) => foldLibraryText(row.artist)),
      );
      const topGenres = new Set(
        profile.genres.slice(0, 8).map((row) => foldLibraryText(row.genre)),
      );
      const scored = tracks
        .filter((track) => (track.plays ?? 0) <= 1)
        .map((track) => {
          const artistHit = topArtists.has(foldLibraryText(track.artist));
          const genreHit = topGenres.has(foldLibraryText(track.genre ?? ''));
          return {
            track,
            score:
              (artistHit ? 2 : 0) +
              (genreHit ? 1.2 : 0) +
              (track.rating ?? 0) / 10 +
              mixHash(seedFor(week), String(track.id)) * 1.4,
            reason: artistHit
              ? `Unplayed ${track.artist} from your library`
              : genreHit
                ? `Unplayed ${track.genre} matching your taste`
                : 'Unplayed in your library',
          };
        });
      const external = (options.externalCandidates ?? [])
        .map((candidate) => ({
          ...candidate,
          reason: topArtists.has(foldLibraryText(candidate.artist))
            ? `New from ${candidate.artist} via ${candidate.source}`
            : `From ${candidate.source}, matching your taste`,
          score:
            (topArtists.has(foldLibraryText(candidate.artist)) ? 2 : 0) +
            mixHash(seedFor(week), candidate.ref),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(({ score: _score, ...candidate }) => candidate);
      return finish(
        kind,
        'Discover Weekly',
        `Unplayed picks for ${week}`,
        seedFor(week),
        week,
        pick(scored, limit),
        external,
      );
    }
    case 'releaseRadar': {
      const followed = new Set((options.followedArtists ?? []).map(foldLibraryText));
      const scored = tracks
        .filter((track) => followed.has(foldLibraryText(track.artist)))
        .map((track) => {
          const added = timeMs(track.createdAt) ?? 0;
          const ageDays = Math.max(0, (now - added) / DAY_MS);
          return {
            track,
            score: 1000 - ageDays + (track.year ?? 0) / 100,
            reason: `Recent from followed artist ${track.artist}`,
          };
        })
        .sort((a, b) => b.score - a.score);
      const external = (options.externalCandidates ?? [])
        .filter((candidate) => followed.has(foldLibraryText(candidate.artist)))
        .sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
        .slice(0, limit)
        .map((candidate) => ({
          ...candidate,
          reason: `New release from ${candidate.artist} via ${candidate.source}`,
        }));
      return finish(
        kind,
        'Release Radar',
        `New from artists you follow, ${week}`,
        seedFor(week),
        week,
        pick(scored, limit),
        external,
      );
    }
    case 'blend': {
      const own = tasteProfile(tracks, history, now);
      const ownWeight = new Map(
        own.artists.map((row) => [foldLibraryText(row.artist), row.weight]),
      );
      const otherWeight = new Map<string, number>();
      for (const entry of options.blendArtists ?? []) {
        if (typeof entry === 'string') otherWeight.set(foldLibraryText(entry), 1);
        else if (entry?.artist)
          otherWeight.set(foldLibraryText(entry.artist), Math.max(0, entry.weight || 1));
      }
      const maxOwn = Math.max(1, ...ownWeight.values());
      const maxOther = Math.max(1, ...otherWeight.values());
      const scored = tracks
        .map((track) => {
          const mine = (ownWeight.get(foldLibraryText(track.artist)) ?? 0) / maxOwn;
          const theirs = (otherWeight.get(foldLibraryText(track.artist)) ?? 0) / maxOther;
          const shared = mine > 0 && theirs > 0;
          return {
            track,
            score:
              Math.min(mine, theirs) * 3 +
              Math.max(mine, theirs) +
              mixHash(seedFor(week), String(track.id)) * 0.8,
            reason: shared
              ? `You both play ${track.artist}`
              : theirs > mine
                ? `From their taste: ${track.artist}`
                : `From your taste: ${track.artist}`,
            side: shared ? 'shared' : theirs > mine ? 'theirs' : 'mine',
          };
        })
        .filter((row) => row.score > 0.85);
      // Fair alternation: shared first, then mine/theirs interleaved.
      const bySide = (side: string) =>
        scored.filter((row) => row.side === side).sort((a, b) => b.score - a.score);
      const shared = bySide('shared');
      const mine = bySide('mine');
      const theirs = bySide('theirs');
      const interleaved: Scored[] = [];
      for (let i = 0; interleaved.length < limit; i++) {
        const before = interleaved.length;
        if (shared[i]) interleaved.push(shared[i]!);
        if (mine[i] && interleaved.length < limit) interleaved.push(mine[i]!);
        if (theirs[i] && interleaved.length < limit) interleaved.push(theirs[i]!);
        if (interleaved.length === before) break;
      }
      return finish(
        kind,
        'Blend',
        'Two tastes, merged fairly',
        seedFor(week),
        week,
        pick(interleaved, limit),
      );
    }
    case 'timeCapsule': {
      const decadePlays = new Map<number, number>();
      for (const track of tracks) {
        if (!track.year) continue;
        const decade = Math.floor(track.year / 10) * 10;
        decadePlays.set(decade, (decadePlays.get(decade) ?? 0) + (track.plays ?? 0) + 1);
      }
      const decade =
        options.decade ??
        [...decadePlays.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ??
        Math.floor(new Date(now).getFullYear() / 10) * 10;
      const scored = tracks
        .filter((track) => track.year != null && track.year >= decade && track.year < decade + 10)
        .map((track) => ({
          track,
          score:
            (track.plays ?? 0) +
            (track.favourite ? 3 : 0) +
            (track.rating ?? 0) +
            mixHash(seedFor(String(decade)), String(track.id)),
          reason: `${track.year} — from your ${decade}s capsule`,
        }));
      return finish(
        kind,
        `Time Capsule: ${decade}s`,
        `Your ${decade}s, in one mix`,
        seedFor(String(decade)),
        `${decade}s`,
        pick(scored, limit),
      );
    }
    case 'mood': {
      const mood = options.mood ?? 'focus';
      const target = MOOD_TARGETS[mood];
      const scored = tracks.map((track) => {
        const parts = [
          inRange(track.bpm, target.bpm),
          inRange(track.energy, target.energy),
          inRange(track.valence, target.valence),
          inRange(track.danceability, target.dance),
        ].filter((value): value is number => value != null);
        const genreHit = target.genres.some((genre) =>
          foldLibraryText(track.genre ?? '').includes(genre),
        );
        const featureScore = parts.length
          ? parts.reduce((sum, value) => sum + value, 0) / parts.length
          : null;
        return {
          track,
          score:
            (featureScore ?? (genreHit ? 0.55 : 0.15)) * 3 +
            mixHash(seedFor(`${day}:${mood}`), String(track.id)) * 0.7,
          reason:
            featureScore != null
              ? `${mood} fit from audio features${track.bpm ? ` (${track.bpm} BPM)` : ''}`
              : genreHit
                ? `${mood} fit from genre (${track.genre}); not analysed yet`
                : `${mood} rotation pick; not analysed yet`,
        };
      });
      return finish(
        kind,
        `${(mood[0] ?? '').toUpperCase()}${mood.slice(1)} Mix`,
        `For ${mood}, generated ${day}`,
        seedFor(`${day}:${mood}`),
        day,
        pick(scored, limit),
      );
    }
    case 'smartShuffle': {
      const seedTrack =
        tracks.find((track) => track.id === options.seedTrackId) ??
        [...tracks].sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0))[0];
      const scored = tracks
        .filter((track) => track.id !== seedTrack?.id)
        .map((track) => {
          let score = mixHash(seedFor(day), String(track.id)) * 1.5;
          const reasons: string[] = [];
          if (seedTrack) {
            if (foldLibraryText(track.artist) === foldLibraryText(seedTrack.artist)) {
              score += 2;
              reasons.push(`same artist as ${seedTrack.title}`);
            }
            if (
              track.genre &&
              foldLibraryText(track.genre) === foldLibraryText(seedTrack.genre ?? '')
            ) {
              score += 1.2;
              reasons.push(`same genre (${track.genre})`);
            }
            if (track.bpm && seedTrack.bpm) {
              const ratio = track.bpm / seedTrack.bpm;
              const folded = Math.min(ratio, 2 / ratio, ratio * 2 > 2 ? ratio / 2 : ratio);
              score += Math.max(0, 1 - Math.abs(1 - folded) * 3);
              if (Math.abs(track.bpm - seedTrack.bpm) <= 6)
                reasons.push(`tempo-matched (${track.bpm} BPM)`);
            }
            if (track.musicalKey && track.musicalKey === seedTrack.musicalKey) {
              score += 0.6;
              reasons.push(`same key (${track.musicalKey})`);
            }
          }
          return {
            track,
            score,
            reason: reasons.length
              ? `Smart shuffle: ${reasons.join(', ')}`
              : 'Smart shuffle rotation',
          };
        });
      const picked = pick(scored, Math.max(0, limit - (seedTrack ? 1 : 0)));
      const withSeed = seedTrack
        ? [{ track: seedTrack, score: 99, reason: 'Seed track' }, ...picked]
        : picked;
      return finish(
        kind,
        'Smart Shuffle',
        seedTrack ? `Seeded by ${seedTrack.title} — ${seedTrack.artist}` : 'Seeded shuffle',
        seedFor(day),
        day,
        withSeed.slice(0, limit),
      );
    }
  }
}

import { foldLibraryText } from './fold-library-text';
import {
  DAY_MS,
  type SmartPlaylistRules,
  type SmartRule,
  type SmartTrackLike,
} from './music-smart-playlist';
import { compareNumber } from './music-smart-playlist-compare-number';
import { isLosslessFormat } from './music-smart-playlist-is-lossless-format';
import { timeMs } from './music-smart-playlist-time-ms';

function matchRule(track: SmartTrackLike, rule: SmartRule, nowMs: number): boolean {
  switch (rule.field) {
    case 'title':
    case 'artist':
    case 'album':
    case 'albumArtist':
    case 'composer':
    case 'genre':
    case 'musicalKey':
    case 'residency':
    case 'source':
    case 'format': {
      const actual = foldLibraryText(String(track[rule.field] ?? ''));
      const expected = foldLibraryText(String(rule.value ?? ''));
      if (rule.operator === 'contains') return actual.includes(expected);
      if (rule.operator === 'startsWith') return actual.startsWith(expected);
      if (rule.operator === 'isNot') return actual !== expected;
      return actual === expected;
    }
    case 'favourite':
      return track.favourite === Boolean(rule.value);
    case 'lossless':
      return isLosslessFormat(track.format) === Boolean(rule.value);
    case 'year':
      return compareNumber(track.year ?? 0, rule.operator, Number(rule.value));
    case 'rating':
      return compareNumber(track.rating ?? 0, rule.operator, Number(rule.value));
    case 'bpm':
      return compareNumber(track.bpm ?? 0, rule.operator, Number(rule.value));
    case 'energy':
    case 'danceability':
    case 'valence':
      return compareNumber(track[rule.field] ?? 0, rule.operator, Number(rule.value));
    case 'loudnessLufs':
      return compareNumber(track.loudnessLufs ?? -70, rule.operator, Number(rule.value));
    case 'durationMinutes':
      return compareNumber((track.durationMs ?? 0) / 60_000, rule.operator, Number(rule.value));
    case 'plays':
      return compareNumber(track.plays ?? 0, rule.operator, Number(rule.value));
    case 'dateAddedDays': {
      const added = timeMs(track.createdAt);
      if (added == null) return false;
      const ageDays = (nowMs - added) / DAY_MS;
      if (rule.operator === 'withinDays') return ageDays <= Number(rule.value);
      if (rule.operator === 'notWithinDays') return ageDays > Number(rule.value);
      return compareNumber(ageDays, rule.operator, Number(rule.value));
    }
    case 'lastPlayedDays': {
      const last = timeMs(track.lastPlayedAt);
      if (rule.operator === 'never') return last == null;
      if (last == null) {
        // Never played counts as infinitely long ago.
        return rule.operator === 'notWithinDays' || rule.operator === 'greaterThan';
      }
      const ageDays = (nowMs - last) / DAY_MS;
      if (rule.operator === 'withinDays') return ageDays <= Number(rule.value);
      if (rule.operator === 'notWithinDays') return ageDays > Number(rule.value);
      return compareNumber(ageDays, rule.operator, Number(rule.value));
    }
    default:
      return false;
  }
}

/** Deterministic pseudo-random rank so a random limit is stable within
 *  a day (same seed) instead of reshuffling on every evaluation. */
function seededRank(seed: number, id: number): number {
  let hash = (seed ^ Math.imul(id, 2654435761)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 2246822519) >>> 0;
  return (hash ^ (hash >>> 13)) >>> 0;
}

export function evaluateSmartPlaylist<T extends SmartTrackLike>(
  tracks: T[],
  rules: SmartPlaylistRules,
  now: Date = new Date(),
): T[] {
  const nowMs = now.getTime();
  const matched = tracks.filter((track) => {
    if (rules.rules.length === 0) return true;
    return rules.match === 'any'
      ? rules.rules.some((rule) => matchRule(track, rule, nowMs))
      : rules.rules.every((rule) => matchRule(track, rule, nowMs));
  });
  if (rules.limit == null || rules.limit <= 0 || matched.length <= rules.limit) return matched;
  const seed = Math.floor(nowMs / DAY_MS);
  const ranked = [...matched].sort((a, b) => {
    switch (rules.limitBy) {
      case 'leastRecent':
        return (timeMs(a.createdAt) ?? 0) - (timeMs(b.createdAt) ?? 0);
      case 'mostPlayed':
        return (b.plays ?? 0) - (a.plays ?? 0) || a.id - b.id;
      case 'random':
        return seededRank(seed, a.id) - seededRank(seed, b.id);
      default:
        return (timeMs(b.createdAt) ?? 0) - (timeMs(a.createdAt) ?? 0);
    }
  });
  return ranked.slice(0, rules.limit);
}

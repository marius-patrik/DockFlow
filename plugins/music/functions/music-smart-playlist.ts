/**
 * Pure smart-playlist logic for the Music panel (slice 5,
 * .agents/plans/music-app.md): rule model, diacritics-insensitive
 * evaluation over library tracks enriched with play history, limit
 * selection and built-in templates. Shared by the server (live
 * evaluation, auto-MCP), the panel rule builder (preview) and
 * .dev/scripts/music-smart-playlist-smoke.ts. No new dependencies.
 */
import { foldLibraryText, type LibraryTrackLike } from '@dockflow/lib/music-library';

export const SMART_FIELDS = [
  'title',
  'artist',
  'album',
  'albumArtist',
  'composer',
  'genre',
  'musicalKey',
  'year',
  'rating',
  'bpm',
  'energy',
  'danceability',
  'valence',
  'loudnessLufs',
  'favourite',
  'residency',
  'source',
  'format',
  'lossless',
  'durationMinutes',
  'dateAddedDays',
  'plays',
  'lastPlayedDays',
] as const;
export type SmartField = (typeof SMART_FIELDS)[number];

export const SMART_OPERATORS = [
  'contains',
  'is',
  'isNot',
  'startsWith',
  'greaterThan',
  'lessThan',
  'atLeast',
  'atMost',
  'withinDays',
  'notWithinDays',
  'never',
] as const;
export type SmartOperator = (typeof SMART_OPERATORS)[number];

export interface SmartRule {
  field: SmartField;
  operator: SmartOperator;
  /** Text for text fields, number for numeric/day fields, boolean for flags. */
  value: string | number | boolean;
}

export type SmartLimitBy = 'mostRecent' | 'leastRecent' | 'mostPlayed' | 'random';

export interface SmartPlaylistRules {
  match: 'all' | 'any';
  rules: SmartRule[];
  limit: number | null;
  limitBy: SmartLimitBy;
}

export interface SmartTrackLike extends LibraryTrackLike {
  source?: string;
  plays?: number;
  lastPlayedAt?: string | Date | null;
}

export const LOSSLESS_FORMATS = new Set([
  'flac',
  'wav',
  'wave',
  'aiff',
  'aif',
  'alac',
  'ape',
  'wv',
]);
export const DAY_MS = 86_400_000;

export function isLosslessFormat(format: string | null | undefined): boolean {
  if (!format) return false;
  return format
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((part) => LOSSLESS_FORMATS.has(part));
}

function timeMs(value: string | Date | null | undefined): number | null {
  if (value == null) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function compareNumber(actual: number, operator: SmartOperator, expected: number): boolean {
  switch (operator) {
    case 'greaterThan':
      return actual > expected;
    case 'lessThan':
      return actual < expected;
    case 'atLeast':
      return actual >= expected;
    case 'atMost':
      return actual <= expected;
    case 'is':
      return actual === expected;
    case 'isNot':
      return actual !== expected;
    default:
      return false;
  }
}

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

/** Validate/normalise untrusted rules JSON (DB, MCP input, import). */
export function parseSmartPlaylistRules(value: unknown): SmartPlaylistRules | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.rules) || raw.rules.length > 50) return null;
  const rules: SmartRule[] = [];
  for (const entry of raw.rules) {
    if (!entry || typeof entry !== 'object') return null;
    const rule = entry as Record<string, unknown>;
    if (!SMART_FIELDS.includes(rule.field as SmartField)) return null;
    if (!SMART_OPERATORS.includes(rule.operator as SmartOperator)) return null;
    if (!['string', 'number', 'boolean'].includes(typeof rule.value)) return null;
    rules.push({
      field: rule.field as SmartField,
      operator: rule.operator as SmartOperator,
      value: rule.value as string | number | boolean,
    });
  }
  const limit =
    typeof raw.limit === 'number' && Number.isFinite(raw.limit)
      ? Math.min(5000, Math.max(1, Math.floor(raw.limit)))
      : null;
  const limitBy = (['mostRecent', 'leastRecent', 'mostPlayed', 'random'] as const).includes(
    raw.limitBy as SmartLimitBy,
  )
    ? (raw.limitBy as SmartLimitBy)
    : 'mostRecent';
  return { match: raw.match === 'any' ? 'any' : 'all', rules, limit, limitBy };
}

export interface SmartPlaylistTemplate {
  id: string;
  name: string;
  rules: SmartPlaylistRules;
}

export const SMART_PLAYLIST_TEMPLATES: SmartPlaylistTemplate[] = [
  {
    id: 'never-played',
    name: 'Never played',
    rules: {
      match: 'all',
      rules: [{ field: 'plays', operator: 'is', value: 0 }],
      limit: null,
      limitBy: 'mostRecent',
    },
  },
  {
    id: 'forgotten-favourites',
    name: 'Forgotten favourites',
    rules: {
      match: 'all',
      rules: [
        { field: 'favourite', operator: 'is', value: true },
        { field: 'lastPlayedDays', operator: 'notWithinDays', value: 90 },
      ],
      limit: null,
      limitBy: 'mostRecent',
    },
  },
  {
    id: 'new-this-month',
    name: 'New this month',
    rules: {
      match: 'all',
      rules: [{ field: 'dateAddedDays', operator: 'withinDays', value: 30 }],
      limit: null,
      limitBy: 'mostRecent',
    },
  },
  {
    id: 'most-played',
    name: 'Most played',
    rules: {
      match: 'all',
      rules: [{ field: 'plays', operator: 'atLeast', value: 1 }],
      limit: 50,
      limitBy: 'mostPlayed',
    },
  },
  {
    id: 'top-rated',
    name: 'Top rated',
    rules: {
      match: 'all',
      rules: [{ field: 'rating', operator: 'atLeast', value: 4 }],
      limit: 100,
      limitBy: 'mostPlayed',
    },
  },
  {
    id: 'lossless',
    name: 'Lossless',
    rules: {
      match: 'all',
      rules: [{ field: 'lossless', operator: 'is', value: true }],
      limit: null,
      limitBy: 'mostRecent',
    },
  },
  {
    id: 'high-energy',
    name: 'High energy',
    rules: {
      match: 'all',
      rules: [{ field: 'energy', operator: 'atLeast', value: 0.7 }],
      limit: 100,
      limitBy: 'mostPlayed',
    },
  },
  {
    id: 'workout-tempo',
    name: 'Workout tempo',
    rules: {
      match: 'all',
      rules: [
        { field: 'bpm', operator: 'atLeast', value: 120 },
        { field: 'danceability', operator: 'atLeast', value: 0.6 },
      ],
      limit: 100,
      limitBy: 'mostPlayed',
    },
  },
  {
    id: 'recently-played',
    name: 'Recently played',
    rules: {
      match: 'all',
      rules: [{ field: 'lastPlayedDays', operator: 'withinDays', value: 7 }],
      limit: 100,
      limitBy: 'mostRecent',
    },
  },
];

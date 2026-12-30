import type { LibraryTrackLike } from './music-library';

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

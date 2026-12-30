/**
 * Pure MCP & automation logic for the Music panel (slice 23,
 * .agents/notes/requirements/music-mcp-automation.md): deterministic natural-language
 * smart-playlist parsing (EN/CS/SK, diacritics-folded) over the
 * existing rules API, the automation event catalogue, webhook URL
 * validation, event envelopes and now-playing summarising. Shared by
 * the server procedures (auto-MCP), the panel Automation view and
 * .dev/scripts/music-automation-smoke.ts. No new dependencies.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { foldLibraryText } from './music-library';
import type { SmartPlaylistRules, SmartRule } from './music-smart-playlist';

export interface SmartPlaylistRequest {
  name: string;
  rules: SmartPlaylistRules;
  explanations: string[];
}

const GENRES = [
  'hip hop',
  'hip-hop',
  'drum and bass',
  'lo-fi',
  'lofi',
  'rock',
  'pop',
  'jazz',
  'metal',
  'rap',
  'electronic',
  'dance',
  'classical',
  'folk',
  'blues',
  'country',
  'punk',
  'indie',
  'ambient',
  'techno',
  'house',
  'soul',
  'funk',
  'reggae',
  'latin',
  'soundtrack',
  'alternative',
  'r&b',
  'rnb',
];

const DAY_UNITS: Array<[RegExp, number]> = [
  [/\b(days?|dni|dnu|den|dna)\b/, 1],
  [/\b(weeks?|tydnu|tydne|tyzden|tyzdna|tyzdne)\b/, 7],
  [/\b(months?|mesicu|mesice|mesiac\w*|mesic\w*)\b/, 30],
  [/\b(years?|roku|rokov|let|roky)\b/, 365],
];

function periodDays(folded: string, match: RegExpMatchArray): number | null {
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const tail = folded.slice(
    (match.index ?? 0) + match[0].length,
    (match.index ?? 0) + match[0].length + 24,
  );
  for (const [pattern, factor] of DAY_UNITS) {
    if (pattern.test(tail)) return Math.round(amount * factor);
  }
  return Math.round(amount);
}

/**
 * Parse a natural-language smart-playlist request into rules.
 * Deterministic and explainable: every recognised phrase becomes one
 * rule plus one explanation; unrecognised text yields a valid
 * empty-rules request (whole library) instead of an error, so an
 * agent can always preview and refine.
 */
export function parseSmartPlaylistRequest(text: string): SmartPlaylistRequest {
  const original = text.trim().slice(0, 500);
  const folded = foldLibraryText(original);
  const rules: SmartRule[] = [];
  const explanations: string[] = [];
  let limit: number | null = null;
  let limitBy: SmartPlaylistRules['limitBy'] = 'mostRecent';
  const add = (rule: SmartRule, explanation: string) => {
    rules.push(rule);
    explanations.push(explanation);
  };

  const limitMatch =
    folded.match(/\b(?:top|first|limit(?:ed)? to|max(?:imum)? of)\s+(\d{1,4})\b/) ??
    folded.match(
      /\b(\d{1,4})\b[^.,;]{0,40}?\b(?:tracks?|songs?|skladeb|skladieb|pisni|piesni|pesniciek|skladby)\b/,
    );
  if (limitMatch) {
    limit = Math.min(5000, Math.max(1, Number(limitMatch[1])));
    explanations.push(`Limited to ${limit} tracks`);
  }
  if (/\b(most played|nejhranejsi|najhranejsie|nejposlouchanejsi|najpocuvanejsie)\b/.test(folded)) {
    limitBy = 'mostPlayed';
    add(
      { field: 'plays', operator: 'greaterThan', value: 0 },
      'Played at least once, most played first',
    );
    if (limit == null) limit = 50;
  }
  if (/\b(random|shuffle|nahodne|nahodny vyber)\b/.test(folded)) {
    limitBy = 'random';
    explanations.push('Random selection (stable within a day)');
    if (limit == null) limit = 50;
  }
  if (/\b(favourites?|favorites?|oblibene|oblubene|oblubeni|oblibeni)\b/.test(folded)) {
    add({ field: 'favourite', operator: 'is', value: true }, 'Favourites only');
  }
  if (/\b(never played|nikdy nehrane|nikdy nehrana|unplayed)\b/.test(folded)) {
    add({ field: 'lastPlayedDays', operator: 'never', value: 0 }, 'Never played');
  }
  const notPlayed = folded.match(
    /\b(?:not played|unplayed|nehrane|nehrana|nepustene|nepustena)(?:\s+\w+){0,3}?\s+(?:in|for|za|poslednych|poslednich)?\s*(\d{1,4})\b/,
  );
  if (notPlayed && !rules.some((rule) => rule.operator === 'never')) {
    const days = periodDays(folded, notPlayed);
    if (days)
      add(
        { field: 'lastPlayedDays', operator: 'notWithinDays', value: days },
        `Not played in the last ${days} days`,
      );
  }
  const playedRecently = folded.match(
    /\b(?:played|hrane|hrana|pustene)(?:\s+\w+){0,2}?\s+(?:in the last|last|za poslednych|za poslednich|poslednych|poslednich)\s+(\d{1,4})\b/,
  );
  if (playedRecently) {
    const days = periodDays(folded, playedRecently);
    if (days)
      add(
        { field: 'lastPlayedDays', operator: 'withinDays', value: days },
        `Played in the last ${days} days`,
      );
  }
  const addedRecently = folded.match(
    /\b(?:added|pridane|pridana|nove|novinky)(?:\s+\w+){0,2}?\s+(?:in the last|last|za poslednych|za poslednich|poslednych|poslednich)\s+(\d{1,4})\b/,
  );
  if (addedRecently) {
    const days = periodDays(folded, addedRecently);
    if (days) {
      add(
        { field: 'dateAddedDays', operator: 'withinDays', value: days },
        `Added in the last ${days} days`,
      );
      limitBy = 'mostRecent';
    }
  } else if (
    /\b(recently added|nedavno pridane|nedavno pridana|new arrivals|new music)\b/.test(folded)
  ) {
    add({ field: 'dateAddedDays', operator: 'withinDays', value: 30 }, 'Added in the last 30 days');
    limitBy = 'mostRecent';
  }
  const rating = folded.match(
    /\b(?:rating|rated|hodnoceni|hodnotenie)(?:\s+\w+){0,2}?\s*(?:at least|over|above|aspon|minimalne|>=?)\s*(\d(?:\.\d)?)\b/,
  );
  if (rating) {
    const value = Math.min(5, Math.max(0, Number(rating[1])));
    add({ field: 'rating', operator: 'atLeast', value }, `Rated at least ${value}`);
  }
  const bpmBetween = folded.match(
    /\b(?:bpm|tempo)(?:\s+\w+){0,2}?\s*(?:between|od)\s*(\d{2,3})\s*(?:and|to|do|-)\s*(\d{2,3})\b/,
  );
  if (bpmBetween) {
    const low = Math.min(Number(bpmBetween[1]), Number(bpmBetween[2]));
    const high = Math.max(Number(bpmBetween[1]), Number(bpmBetween[2]));
    add({ field: 'bpm', operator: 'atLeast', value: low }, `Tempo at least ${low} BPM`);
    add({ field: 'bpm', operator: 'atMost', value: high }, `Tempo at most ${high} BPM`);
  } else {
    const bpmOver =
      folded.match(
        /\b(?:over|above|faster than|nad|rychlejsie ako|rychlejsi nez)\s*(\d{2,3})\s*bpm\b/,
      ) ?? folded.match(/\bbpm\s*(?:over|above|nad|>=?)\s*(\d{2,3})\b/);
    const bpmUnder =
      folded.match(
        /\b(?:under|below|slower than|pod|pomalsie ako|pomalejsi nez)\s*(\d{2,3})\s*bpm\b/,
      ) ?? folded.match(/\bbpm\s*(?:under|below|pod|<=?)\s*(\d{2,3})\b/);
    if (bpmOver)
      add(
        { field: 'bpm', operator: 'greaterThan', value: Number(bpmOver[1]) },
        `Tempo over ${bpmOver[1]} BPM`,
      );
    if (bpmUnder)
      add(
        { field: 'bpm', operator: 'lessThan', value: Number(bpmUnder[1]) },
        `Tempo under ${bpmUnder[1]} BPM`,
      );
  }
  if (/\b(high energy|energetic|energicke|energicka|workout|running|gym|party)\b/.test(folded)) {
    add({ field: 'energy', operator: 'atLeast', value: 0.7 }, 'High energy (at least 0.7)');
  }
  if (
    /\b(low energy|calm|chill|relax\w*|kludne|klidne|pokojne|sleep|spanie|spani)\b/.test(folded)
  ) {
    add({ field: 'energy', operator: 'atMost', value: 0.4 }, 'Low energy (at most 0.4)');
  }
  if (
    /\b(focus|concentration|study|studying|work|praca|prace|ucenie|uceni|sustredenie|soustredeni)\b/.test(
      folded,
    )
  ) {
    add({ field: 'energy', operator: 'atMost', value: 0.6 }, 'Focus-friendly energy (at most 0.6)');
    add(
      { field: 'danceability', operator: 'atMost', value: 0.6 },
      'Focus-friendly danceability (at most 0.6)',
    );
  }
  if (
    /\b(danceable|dance|tanecne|tanecna|tancovanie|tancovani)\b/.test(folded) &&
    !/\bgenre\b/.test(folded)
  ) {
    // A bare "dance" is a genre below; danceability needs the adjective
    // or a dancing verb, so only add the rule for those forms.
    if (/\b(danceable|tanecne|tanecna|tancovanie|tancovani)\b/.test(folded)) {
      add({ field: 'danceability', operator: 'atLeast', value: 0.7 }, 'Danceable (at least 0.7)');
    }
  }
  if (/\b(happy|uplifting|vesele|vesela|radostne|feel good|feel-good)\b/.test(folded)) {
    add(
      { field: 'valence', operator: 'atLeast', value: 0.6 },
      'Happy / uplifting (valence at least 0.6)',
    );
  }
  if (/\b(sad|melancholy|melancholic|smutne|smutna|melancholicke)\b/.test(folded)) {
    add(
      { field: 'valence', operator: 'atMost', value: 0.4 },
      'Sad / melancholic (valence at most 0.4)',
    );
  }
  if (/\b(lossless|flac|bezstratove|bezstratova)\b/.test(folded)) {
    add({ field: 'lossless', operator: 'is', value: true }, 'Lossless files only');
  }
  for (const genre of GENRES) {
    const pattern = new RegExp(`\\b${genre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
    if (pattern.test(folded)) {
      add({ field: 'genre', operator: 'contains', value: genre }, `Genre contains "${genre}"`);
      break;
    }
  }
  const quotedArtist = original.match(/\b(?:by|from|od)\s+["'“]([^"'”]{2,80})["'”]/i);
  const plainArtist = quotedArtist
    ? null
    : original.match(/\b(?:by|from|od)\s+([A-ZÀ-Ž][\wÀ-ž&.'-]*(?:\s+[A-ZÀ-Ž][\wÀ-ž&.'-]*){0,3})/);
  const artist = (quotedArtist?.[1] ?? plainArtist?.[1] ?? '').trim();
  if (artist) {
    add({ field: 'artist', operator: 'contains', value: artist }, `Artist contains "${artist}"`);
  }
  const decade = folded.match(/\b((?:19|20)\d)0s\b/) ?? folded.match(/\b([5-9]0)s\b/);
  if (decade) {
    const start =
      (decade[1] ?? '').length === 3 ? Number(`${decade[1]}0`) : 1900 + Number(decade[1]);
    add({ field: 'year', operator: 'atLeast', value: start }, `Released in ${start} or later`);
    add(
      { field: 'year', operator: 'atMost', value: start + 9 },
      `Released in ${start + 9} or earlier`,
    );
  } else {
    const before = folded.match(/\b(?:before|pred|do roku)\s+((?:19|20)\d{2})\b/);
    const after = folded.match(/\b(?:after|since|from|po|od roku|od)\s+((?:19|20)\d{2})\b/);
    if (before)
      add(
        { field: 'year', operator: 'lessThan', value: Number(before[1]) },
        `Released before ${before[1]}`,
      );
    if (after)
      add(
        { field: 'year', operator: 'atLeast', value: Number(after[1]) },
        `Released in ${after[1]} or later`,
      );
  }
  const durationUnder = folded.match(
    /\b(?:under|shorter than|kratsie ako|kratsi nez|do)\s*(\d{1,3})\s*(?:minutes?|min|minut\w*)\b/,
  );
  const durationOver = folded.match(
    /\b(?:over|longer than|dlhsie ako|delsi nez|nad)\s*(\d{1,3})\s*(?:minutes?|min|minut\w*)\b/,
  );
  if (durationUnder)
    add(
      { field: 'durationMinutes', operator: 'lessThan', value: Number(durationUnder[1]) },
      `Shorter than ${durationUnder[1]} minutes`,
    );
  if (durationOver)
    add(
      { field: 'durationMinutes', operator: 'greaterThan', value: Number(durationOver[1]) },
      `Longer than ${durationOver[1]} minutes`,
    );

  const name =
    original.length > 0
      ? original.charAt(0).toUpperCase() + original.slice(1, 80)
      : 'Smart playlist';
  return {
    name: name.slice(0, 200),
    rules: { match: 'all', rules, limit, limitBy },
    explanations,
  };
}

export const MUSIC_AUTOMATION_EVENTS = [
  'track.change',
  'playlist.created',
  'playlist.updated',
  'playlist.deleted',
  'queue.changed',
  'automation.test',
] as const;
export type MusicAutomationEventType = (typeof MUSIC_AUTOMATION_EVENTS)[number];

export interface MusicAutomationEvent {
  id: string;
  type: MusicAutomationEventType;
  createdAt: string;
  data: Record<string, unknown>;
}

export function buildAutomationEvent(
  type: MusicAutomationEventType,
  data: Record<string, unknown>,
  id: string,
  now: Date = new Date(),
): MusicAutomationEvent {
  return { id, type, createdAt: now.toISOString(), data };
}

const METADATA_HOSTS = new Set(['169.254.169.254', 'metadata.google.internal', 'metadata']);

/**
 * Webhook target validation. LAN addresses are allowed (subscription
 * management is host-access gated, and home automation lives on the
 * LAN); embedded credentials and cloud-metadata endpoints are not.
 */
export function validateWebhookUrl(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch (error) {
    ignoreCaughtError(
      'validate webhook url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return { ok: false, error: 'Not a valid URL' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'Webhook URL must be http or https' };
  }
  if (url.username || url.password) {
    return { ok: false, error: 'Webhook URL must not embed credentials' };
  }
  if (METADATA_HOSTS.has(url.hostname.toLowerCase())) {
    return { ok: false, error: 'Webhook URL host is not allowed' };
  }
  return { ok: true, url: url.href };
}

export interface NowPlayingQueueLike {
  items: Array<{ trackId: number | null; title: string; artist: string }>;
  currentIndex: number;
  contextLabel: string;
  shuffle: boolean;
  repeat: string;
}

export interface NowPlayingDeviceLike {
  deviceId: string;
  name: string;
  online: boolean;
  lastSeenMs: number;
  state: {
    playing?: boolean;
    title?: string;
    artist?: string;
    positionSec?: number;
    durationSec?: number;
    volume?: number;
  };
}

/** One now-playing summary from the persisted queue + device states. */
export function summariseNowPlaying(
  queue: NowPlayingQueueLike | null,
  devices: NowPlayingDeviceLike[],
) {
  const current =
    queue && queue.currentIndex >= 0 ? (queue.items[queue.currentIndex] ?? null) : null;
  const freshest = [...devices].sort((a, b) => b.lastSeenMs - a.lastSeenMs)[0] ?? null;
  return {
    current,
    queueLength: queue?.items.length ?? 0,
    currentIndex: queue?.currentIndex ?? -1,
    contextLabel: queue?.contextLabel ?? '',
    shuffle: queue?.shuffle ?? false,
    repeat: queue?.repeat ?? 'off',
    playing: freshest?.state.playing ?? false,
    positionSec: freshest?.state.positionSec ?? 0,
    durationSec: freshest?.state.durationSec ?? 0,
    volume: freshest?.state.volume ?? null,
    device: freshest
      ? { deviceId: freshest.deviceId, name: freshest.name, online: freshest.online }
      : null,
    devicesOnline: devices.filter((device) => device.online).length,
  };
}

/** MCP resources + prompts catalogue, shown in the panel. */
export const MUSIC_MCP_RESOURCES = [
  { uri: 'dockflow://state/music/now-playing', title: 'Music now playing' },
  { uri: 'dockflow://state/music/queue', title: 'Music queue' },
  { uri: 'dockflow://state/music/stats', title: 'Music library stats' },
] as const;

export const MUSIC_MCP_PROMPTS = [
  { name: 'dockflow_music_build_playlist', title: 'Build a playlist' },
  { name: 'dockflow_music_rediscover', title: 'Rediscover my library' },
  { name: 'dockflow_music_focus_mix', title: 'Focus mix' },
] as const;

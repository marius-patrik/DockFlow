/**
 * Seeded radio depth (music slice 42): song/artist/genre/mood radio
 * generated from the account library — scoring, artist spacing, endless
 * refill, ICY artwork matching, scheduled-recording plan validation.
 * Pure logic, no I/O.
 */
export type RadioSeedKind = 'song' | 'artist' | 'genre' | 'mood';
export interface RadioCandidate {
  id: number;
  title: string;
  artist: string;
  genre: string;
  bpm: number | null;
  energy: number | null;
  rating: number;
  favourite: boolean;
  artworkUrl: string | null;
}
export interface RadioPick extends RadioCandidate {
  score: number;
  reason: string;
}
export const RADIO_MOODS = {
  focus: { bpm: [70, 110], energy: [0.2, 0.55] },
  chill: { bpm: [60, 100], energy: [0.1, 0.45] },
  workout: { bpm: [120, 170], energy: [0.65, 1] },
  party: { bpm: [110, 140], energy: [0.6, 1] },
  sleep: { bpm: [40, 80], energy: [0, 0.3] },
  drive: { bpm: [90, 130], energy: [0.4, 0.8] },
} as const;
export type RadioMood = keyof typeof RADIO_MOODS;
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) {
    h ^= c.codePointAt(0) ?? 0;
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}
const inRange = (v: number | null, [lo, hi]: readonly [number, number]) =>
  v === null
    ? 0.3
    : v >= lo && v <= hi
      ? 1
      : Math.max(0, 1 - Math.min(Math.abs(v - lo), Math.abs(v - hi)) / Math.max(hi - lo, 1));

export function scoreRadioCandidate(
  c: RadioCandidate,
  kind: RadioSeedKind,
  seed: string,
  seedTrack?: RadioCandidate,
): { score: number; reason: string } {
  let score =
    hash(`${kind}:${fold(seed)}:${c.id}`) * 0.25 + c.rating * 0.04 + (c.favourite ? 0.15 : 0);
  let reason = 'library rotation';
  if (kind === 'artist' && fold(c.artist) === fold(seed)) {
    score += 2;
    reason = 'seed artist';
  }
  if (kind === 'genre' && fold(c.genre).includes(fold(seed))) {
    score += 2;
    reason = 'seed genre';
  }
  if (kind === 'mood' && seed in RADIO_MOODS) {
    const m = RADIO_MOODS[seed as RadioMood];
    score += inRange(c.bpm, m.bpm) + inRange(c.energy, m.energy);
    reason = `${seed} tempo/energy fit`;
  }
  if (kind === 'song' && seedTrack) {
    if (c.id === seedTrack.id) {
      score += 10;
      reason = 'seed track';
    } else {
      if (fold(c.artist) === fold(seedTrack.artist)) {
        score += 0.8;
        reason = 'same artist as seed';
      }
      if (c.genre && fold(c.genre) === fold(seedTrack.genre)) {
        score += 0.7;
        reason = 'same genre as seed';
      }
      if (c.bpm && seedTrack.bpm)
        score += Math.max(0, 1 - Math.abs(c.bpm - seedTrack.bpm) / 60) * 0.5;
      if (c.energy !== null && seedTrack.energy !== null)
        score += Math.max(0, 1 - Math.abs(c.energy - seedTrack.energy)) * 0.5;
    }
  }
  return { score: Math.round(score * 1000) / 1000, reason };
}

/** Greedy pick with artist spacing (no repeat artist within 3 when avoidable). */
export function buildRadioQueue(
  candidates: RadioCandidate[],
  kind: RadioSeedKind,
  seed: string,
  opts: {
    limit?: number | undefined;
    excludeIds?: number[] | undefined;
    seedTrack?: RadioCandidate | undefined;
  } = {},
): RadioPick[] {
  const limit = Math.min(Math.max(opts.limit ?? 25, 1), 100);
  const exclude = new Set(opts.excludeIds ?? []);
  const scored = candidates
    .filter((c) => !exclude.has(c.id))
    .map((c) => ({ ...c, ...scoreRadioCandidate(c, kind, seed, opts.seedTrack) }))
    .sort((a, b) => b.score - a.score || a.id - b.id);
  const out: RadioPick[] = [];
  const deferred: RadioPick[] = [];
  for (const pick of scored) {
    if (out.length >= limit) break;
    const recent = out.slice(-3).some((p) => fold(p.artist) === fold(pick.artist) && pick.artist);
    if (recent && out.length > 0) deferred.push(pick);
    else out.push(pick);
  }
  for (const pick of deferred) {
    if (out.length >= limit) break;
    out.push(pick);
  }
  return out;
}

/** Match an ICY "Artist - Title" against library tracks for artwork. */
export function matchNowPlayingArtwork(
  artist: string,
  title: string,
  candidates: RadioCandidate[],
): RadioCandidate | null {
  let best: RadioCandidate | null = null;
  let bestScore = 0;
  for (const c of candidates) {
    if (!c.artworkUrl) continue;
    let s = 0;
    if (title && fold(c.title) === fold(title)) s += 2;
    else if (title && fold(c.title).includes(fold(title))) s += 1;
    if (artist && fold(c.artist) === fold(artist)) s += 2;
    else if (artist && fold(c.artist).includes(fold(artist))) s += 1;
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return bestScore >= 2 ? best : null;
}

export function planStreamRecording(input: {
  stationName: string;
  streamUrl: string;
  startsAt: string;
  durationMin: number;
  format?: string | undefined;
}) {
  const errors: string[] = [];
  let url: URL | null = null;
  try {
    url = new URL(input.streamUrl);
  } catch {
    errors.push('invalid stream URL');
  }
  if (url && !['http:', 'https:'].includes(url.protocol)) errors.push('stream URL must be http(s)');
  if (url?.username || url?.password) errors.push('credentials in stream URL refused');
  const start = Date.parse(input.startsAt);
  if (!Number.isFinite(start)) errors.push('invalid start time');
  const durationMin = Math.min(Math.max(Math.round(input.durationMin) || 0, 1), 24 * 60);
  const format = ['mp3', 'aac', 'ogg', 'opus'].includes(input.format ?? '') ? input.format : 'mp3';
  return {
    ok: errors.length === 0,
    errors,
    stationName: input.stationName.slice(0, 200),
    startsAt: Number.isFinite(start) ? new Date(start).toISOString() : null,
    endsAt: Number.isFinite(start) ? new Date(start + durationMin * 60000).toISOString() : null,
    durationMin,
    format,
    estimatedMb: Math.round(((durationMin * 60 * 128) / 8 / 1024) * 10) / 10,
    note: 'Plan validated; capture transport is the follow-up slice.',
  };
}

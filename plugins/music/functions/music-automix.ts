/**
 * Music slice 12: automix / harmonic mixing (.agents/requirements/music-app.md).
 * Pure transition scoring over slice-11 analysis (BPM, Camelot key,
 * energy, loudness): key relation, tempo match incl. half/double-time,
 * energy-arc fit and loudness step combine into a 0-100 score with a
 * concrete crossfade plan (seconds, curve, tempo adjust). `planAutomix`
 * greedily orders a set from a seed with artist spacing; `smartShuffle`
 * is a deterministic seeded shuffle with the same spacing rule.
 */

export interface AutomixTrack {
  id: number;
  title: string;
  artist: string;
  bpm: number | null;
  /** Camelot code ("8A") or key name ("A minor", "Am", "F# major"). */
  musicalKey: string;
  energy: number | null;
  loudnessLufs: number | null;
  durationMs: number | null;
  favourite?: boolean;
  rating?: number;
  introSilenceSec?: number | null;
  outroSilenceSec?: number | null;
}

export type EnergyArc = 'flat' | 'build' | 'peak' | 'cooldown';
export type KeyRelation =
  'same' | 'relative' | 'adjacent' | 'energy-boost' | 'mood-shift' | 'clash' | 'unknown';

export interface TransitionPlan {
  fromId: number;
  toId: number;
  score: number;
  keyRelation: KeyRelation;
  /** Signed tempo difference after half/double-time folding, percent. */
  bpmDeltaPct: number | null;
  /** Playback-rate adjust for the incoming track to beatmatch, percent. */
  tempoAdjustPct: number | null;
  energyDelta: number | null;
  loudnessDeltaDb: number | null;
  crossfadeSec: number;
  curve: 'equal-power' | 'linear' | 's-curve';
  /** Start the crossfade this many seconds before the outgoing track ends. */
  startBeforeEndSec: number;
}

export const CAMELOT_MAJOR = [
  '8B',
  '3B',
  '10B',
  '5B',
  '12B',
  '7B',
  '2B',
  '9B',
  '4B',
  '11B',
  '6B',
  '1B',
];
export const CAMELOT_MINOR = [
  '5A',
  '12A',
  '7A',
  '2A',
  '9A',
  '4A',
  '11A',
  '6A',
  '1A',
  '8A',
  '3A',
  '10A',
];
export const PITCH: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  DB: 1,
  D: 2,
  'D#': 3,
  EB: 3,
  E: 4,
  FB: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  GB: 6,
  G: 7,
  'G#': 8,
  AB: 8,
  A: 9,
  'A#': 10,
  BB: 10,
  B: 11,
  CB: 11,
};

/** Parse a Camelot code or key name into a Camelot code, else null. */
export function parseCamelot(raw: string): string | null {
  const text = (raw ?? '').trim();
  const code = text.match(/^(1[0-2]|[1-9])([AB])$/i);
  if (code) return `${Number(code[1])}${(code[2] as string).toUpperCase()}`;
  const named = text.match(/^([A-Ga-g])([#b♯♭]?)\s*(major|minor|maj|min|m)?$/i);
  if (!named) return null;
  const accidental =
    named[2] === '♯' ? '#' : named[2] === '♭' ? 'B' : (named[2] ?? '').toUpperCase();
  const pitch = PITCH[`${(named[1] as string).toUpperCase()}${accidental}`];
  if (pitch === undefined) return null;
  const minor = /^(minor|min|m)$/i.test(named[3] ?? '');
  return (minor ? CAMELOT_MINOR : CAMELOT_MAJOR)[pitch] ?? null;
}

function splitCamelot(code: string): { num: number; letter: 'A' | 'B' } {
  return { num: Number(code.slice(0, -1)), letter: code.slice(-1) as 'A' | 'B' };
}

export function keyRelation(from: string, to: string): KeyRelation {
  const a = parseCamelot(from);
  const b = parseCamelot(to);
  if (!a || !b) return 'unknown';
  if (a === b) return 'same';
  const left = splitCamelot(a);
  const right = splitCamelot(b);
  const step = (((right.num - left.num) % 12) + 12) % 12;
  if (left.num === right.num) return 'relative';
  if (left.letter === right.letter && (step === 1 || step === 11)) return 'adjacent';
  if (left.letter === right.letter && step === 2) return 'energy-boost';
  if (left.letter !== right.letter && (step === 1 || step === 11)) return 'mood-shift';
  return 'clash';
}

export const KEY_SCORE: Record<KeyRelation, number> = {
  same: 40,
  relative: 36,
  adjacent: 34,
  'energy-boost': 28,
  'mood-shift': 22,
  clash: 4,
  unknown: 18,
};

/** Fold a BPM ratio into [sqrt(1/2), sqrt(2)) so half/double-time match. */
export function foldedBpmDeltaPct(fromBpm: number, toBpm: number): number {
  let ratio = toBpm / fromBpm;
  while (ratio >= Math.SQRT2) ratio /= 2;
  while (ratio < Math.SQRT1_2) ratio *= 2;
  return Math.round((ratio - 1) * 1000) / 10;
}

/** Target energy (0..1) at a position in the set for each arc shape. */
export function arcTargetEnergy(arc: EnergyArc, position: number, length: number): number {
  const t = length <= 1 ? 0 : position / (length - 1);
  switch (arc) {
    case 'build':
      return 0.35 + 0.55 * t;
    case 'cooldown':
      return 0.85 - 0.5 * t;
    case 'peak':
      return 0.45 + 0.5 * Math.sin(Math.PI * t);
    default:
      return 0.6;
  }
}

export function scoreTransition(
  from: AutomixTrack,
  to: AutomixTrack,
  options: { arc?: EnergyArc; position?: number; length?: number } = {},
): TransitionPlan {
  const relation = keyRelation(from.musicalKey, to.musicalKey);
  let score = KEY_SCORE[relation];

  let bpmDeltaPct: number | null = null;
  let tempoAdjustPct: number | null = null;
  if (from.bpm && to.bpm) {
    bpmDeltaPct = foldedBpmDeltaPct(from.bpm, to.bpm);
    const abs = Math.abs(bpmDeltaPct);
    score += abs <= 1 ? 35 : abs <= 3 ? 32 : abs <= 6 ? 26 : abs <= 10 ? 17 : abs <= 16 ? 8 : 0;
    tempoAdjustPct = Math.abs(bpmDeltaPct) <= 8 ? Math.round(-bpmDeltaPct * 10) / 10 : null;
  } else {
    score += 14;
  }

  let energyDelta: number | null = null;
  if (from.energy !== null && to.energy !== null) {
    energyDelta = Math.round((to.energy - from.energy) * 100) / 100;
    const target = arcTargetEnergy(
      options.arc ?? 'flat',
      options.position ?? 1,
      options.length ?? 2,
    );
    const arcMiss = Math.abs(to.energy - target);
    score += Math.max(0, 15 - arcMiss * 30 - Math.abs(energyDelta) * 8);
  } else {
    score += 7;
  }

  let loudnessDeltaDb: number | null = null;
  if (from.loudnessLufs !== null && to.loudnessLufs !== null) {
    loudnessDeltaDb = Math.round((to.loudnessLufs - from.loudnessLufs) * 10) / 10;
    score += Math.max(0, 10 - Math.abs(loudnessDeltaDb) * 1.6);
  } else {
    score += 5;
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  const beatmatched = bpmDeltaPct !== null && Math.abs(bpmDeltaPct) <= 6;
  const crossfadeSec =
    beatmatched && relation !== 'clash' ? 12 : score >= 70 ? 8 : score >= 45 ? 5 : 2;
  const curve = beatmatched ? 'equal-power' : score >= 45 ? 's-curve' : 'linear';
  const outro = from.outroSilenceSec ?? 0;
  const intro = to.introSilenceSec ?? 0;
  return {
    fromId: from.id,
    toId: to.id,
    score,
    keyRelation: relation,
    bpmDeltaPct,
    tempoAdjustPct,
    energyDelta,
    loudnessDeltaDb,
    crossfadeSec,
    curve,
    startBeforeEndSec:
      Math.round((crossfadeSec + Math.min(outro, 10) - Math.min(intro, 5)) * 10) / 10,
  };
}

export interface AutomixPlan {
  tracks: AutomixTrack[];
  transitions: TransitionPlan[];
  averageScore: number;
  totalDurationMs: number;
}

const foldArtist = (artist: string) => artist.trim().toLowerCase();

/**
 * Greedy harmonic ordering from a seed (or the highest-energy favourite
 * when no seed): each step takes the best-scoring remaining track,
 * penalising same-artist repeats inside the spacing window. Fully
 * deterministic — ties break by favourite, rating, then id.
 */
export function planAutomix(
  tracks: AutomixTrack[],
  options: {
    seedId?: number | null;
    length?: number;
    arc?: EnergyArc;
    artistSpacing?: number;
  } = {},
): AutomixPlan {
  const length = Math.max(0, Math.min(options.length ?? 20, tracks.length));
  const arc = options.arc ?? 'build';
  const spacing = options.artistSpacing ?? 3;
  const pool = [...tracks];
  if (!length) return { tracks: [], transitions: [], averageScore: 0, totalDurationMs: 0 };

  let seedIndex = pool.findIndex((track) => track.id === options.seedId);
  if (seedIndex < 0) {
    seedIndex = pool.reduce(
      (best, track, index) =>
        (track.favourite ? 1 : 0) * 2 + (track.energy ?? 0) >
        (pool[best]?.favourite ? 1 : 0) * 2 + (pool[best]?.energy ?? 0)
          ? index
          : best,
      0,
    );
  }
  const ordered = [pool.splice(seedIndex, 1)[0] as AutomixTrack];
  const transitions: TransitionPlan[] = [];

  while (ordered.length < length && pool.length) {
    const from = ordered[ordered.length - 1] as AutomixTrack;
    const recentArtists = ordered.slice(-spacing).map((track) => foldArtist(track.artist));
    let bestIndex = 0;
    let bestRank = -Infinity;
    let bestPlan: TransitionPlan | null = null;
    pool.forEach((candidate, index) => {
      const plan = scoreTransition(from, candidate, {
        arc,
        position: ordered.length,
        length,
      });
      let rank = plan.score;
      if (candidate.artist && recentArtists.includes(foldArtist(candidate.artist))) rank -= 25;
      if (candidate.favourite) rank += 3;
      rank += (candidate.rating ?? 0) * 0.5;
      rank -= index * 0.0001; // stable, deterministic tie-break
      if (rank > bestRank) {
        bestRank = rank;
        bestIndex = index;
        bestPlan = plan;
      }
    });
    ordered.push(pool.splice(bestIndex, 1)[0] as AutomixTrack);
    if (bestPlan) transitions.push(bestPlan);
  }

  return {
    tracks: ordered,
    transitions,
    averageScore: transitions.length
      ? Math.round(transitions.reduce((sum, t) => sum + t.score, 0) / transitions.length)
      : 0,
    totalDurationMs: ordered.reduce((sum, track) => sum + (track.durationMs ?? 0), 0),
  };
}

/** Ranked harmonic next-track candidates for one seed track. */
export function harmonicNext(
  seed: AutomixTrack,
  tracks: AutomixTrack[],
  limit = 10,
): { track: AutomixTrack; transition: TransitionPlan }[] {
  return tracks
    .filter((track) => track.id !== seed.id)
    .map((track) => ({ track, transition: scoreTransition(seed, track) }))
    .sort((a, b) => b.transition.score - a.transition.score || a.track.id - b.track.id)
    .slice(0, Math.max(0, limit));
}

/**
 * Deterministic smart shuffle: seeded PRNG order repaired so no artist
 * repeats inside the spacing window where avoidable.
 */
export function smartShuffle<T extends { artist: string }>(
  tracks: T[],
  seed = 1,
  artistSpacing = 3,
): T[] {
  let state = seed >>> 0 || 1;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const pool = [...tracks];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j] as T, pool[i] as T];
  }
  const ordered: T[] = [];
  while (pool.length) {
    const recent = ordered.slice(-artistSpacing).map((track) => foldArtist(track.artist));
    // Among spacing-legal candidates prefer the artist with the most
    // tracks left, so the tail cannot paint itself into a corner.
    const remaining = new Map<string, number>();
    for (const track of pool)
      remaining.set(foldArtist(track.artist), (remaining.get(foldArtist(track.artist)) ?? 0) + 1);
    let index = -1;
    let bestRemaining = -1;
    pool.forEach((track, i) => {
      if (track.artist && recent.includes(foldArtist(track.artist))) return;
      const count = remaining.get(foldArtist(track.artist)) ?? 0;
      if (count > bestRemaining) {
        bestRemaining = count;
        index = i;
      }
    });
    ordered.push(pool.splice(index < 0 ? 0 : index, 1)[0] as T);
  }
  return ordered;
}

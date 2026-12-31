import {
  RADIO_MOODS,
  type RadioCandidate,
  type RadioMood,
  type RadioSeedKind,
} from '@dockflow/plugin-music/functions/music-radio-depth';
import { fold } from './music-radio-depth-fold';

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

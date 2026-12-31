/**
 * One GM drum hit (channel 10, index 9): kick/toms are pitch-dropping
 * sines, snare/hats/cymbals are shaped noise. Returns the hit length
 * in seconds; the note's own length only caps open hats/cymbals.
 */
export function drumShape(note: number): {
  seconds: number;
  kind: 'kick' | 'tom' | 'noise';
  decay: number;
} {
  if (note === 35 || note === 36) return { seconds: 0.35, kind: 'kick', decay: 9 };
  if (note >= 41 && note <= 50) return { seconds: 0.4, kind: 'tom', decay: 7 };
  if (note === 42 || note === 44) return { seconds: 0.06, kind: 'noise', decay: 55 };
  if (note === 46) return { seconds: 0.6, kind: 'noise', decay: 6 };
  if (note === 49 || note === 52 || note === 55 || note === 57)
    return { seconds: 1.2, kind: 'noise', decay: 3.5 };
  if (note === 51 || note === 53 || note === 59) return { seconds: 0.5, kind: 'noise', decay: 8 };
  if (note === 38 || note === 40) return { seconds: 0.22, kind: 'noise', decay: 16 };
  return { seconds: 0.25, kind: 'noise', decay: 12 };
}

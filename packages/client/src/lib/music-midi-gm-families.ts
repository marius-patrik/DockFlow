/**
 * Per General-MIDI program family (program / 8): harmonic weights
 * and an amplitude envelope. Families: piano, chromatic percussion,
 * organ, guitar, bass, strings, ensemble, brass, reed, pipe, synth
 * lead, synth pad, synth effects, ethnic, percussive, sound effects.
 */
export const GM_FAMILIES: Array<{
  harmonics: number[];
  attackSeconds: number;
  /** Exponential decay toward `sustainLevel` while the note sounds. */
  decaySeconds: number;
  sustainLevel: number;
}> = [
  { harmonics: [1, 0.5, 0.25, 0.12], attackSeconds: 0.003, decaySeconds: 1.2, sustainLevel: 0.25 },
  { harmonics: [1, 0.3, 0.6], attackSeconds: 0.002, decaySeconds: 0.4, sustainLevel: 0.05 },
  { harmonics: [1, 0.6, 0.3, 0.2], attackSeconds: 0.01, decaySeconds: 4, sustainLevel: 0.9 },
  { harmonics: [1, 0.4, 0.2, 0.08], attackSeconds: 0.003, decaySeconds: 0.8, sustainLevel: 0.2 },
  { harmonics: [1, 0.35, 0.1], attackSeconds: 0.005, decaySeconds: 1.5, sustainLevel: 0.5 },
  {
    harmonics: [1, 0.5, 0.33, 0.25, 0.2],
    attackSeconds: 0.08,
    decaySeconds: 4,
    sustainLevel: 0.85,
  },
  { harmonics: [1, 0.5, 0.33, 0.25], attackSeconds: 0.06, decaySeconds: 4, sustainLevel: 0.85 },
  { harmonics: [1, 0.6, 0.4, 0.25, 0.15], attackSeconds: 0.03, decaySeconds: 3, sustainLevel: 0.8 },
  { harmonics: [1, 0.1, 0.45, 0.05, 0.2], attackSeconds: 0.02, decaySeconds: 3, sustainLevel: 0.8 },
  { harmonics: [1, 0.15, 0.05], attackSeconds: 0.02, decaySeconds: 4, sustainLevel: 0.9 },
  {
    harmonics: [1, 0.5, 0.33, 0.25, 0.2, 0.16],
    attackSeconds: 0.01,
    decaySeconds: 3,
    sustainLevel: 0.8,
  },
  { harmonics: [1, 0.4, 0.2, 0.1], attackSeconds: 0.25, decaySeconds: 5, sustainLevel: 0.85 },
  { harmonics: [1, 0.3, 0.5, 0.2], attackSeconds: 0.05, decaySeconds: 2, sustainLevel: 0.5 },
  { harmonics: [1, 0.45, 0.18], attackSeconds: 0.003, decaySeconds: 0.7, sustainLevel: 0.15 },
  { harmonics: [1, 0.7, 0.4], attackSeconds: 0.002, decaySeconds: 0.3, sustainLevel: 0.05 },
  { harmonics: [1, 0.5, 0.7, 0.3], attackSeconds: 0.01, decaySeconds: 1, sustainLevel: 0.3 },
];

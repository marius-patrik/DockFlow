export function avSyncCorrection(driftMs: number): {
  action: 'none' | 'resample' | 'resync';
  atempoFactor: number;
  audioFilter: string | null;
  reason: string;
} {
  if (Math.abs(driftMs) <= 20) {
    return {
      action: 'none',
      atempoFactor: 1,
      audioFilter: null,
      reason: 'Drift inaudible (≤20 ms)',
    };
  }
  if (Math.abs(driftMs) <= 200) {
    // Stretch/compress audio by up to 0.2% until drift is absorbed.
    const factor = driftMs > 0 ? 1.002 : 0.998;
    return {
      action: 'resample',
      atempoFactor: factor,
      audioFilter: `aresample=async=1:first_pts=0,atempo=${factor}`,
      reason: 'Gradual resample compensation against the audio clock',
    };
  }
  return {
    action: 'resync',
    atempoFactor: 1,
    audioFilter: 'aresample=async=1000:first_pts=0',
    reason: 'Drift too large to absorb: hard resync to the audio clock',
  };
}

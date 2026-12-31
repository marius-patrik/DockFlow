import { clamp } from './video-playback-depth';

/* Master volume --------------------------------------------------------- */

export function effectiveVolume(input: {
  panelVolume: number;
  masterVolume: number;
  panelMuted?: boolean | undefined;
  masterMuted?: boolean | undefined;
}) {
  const panel = clamp(input.panelVolume, 0, 1.5, 1);
  const master = clamp(input.masterVolume, 0, 1.5, 1);
  const muted = Boolean(input.panelMuted || input.masterMuted);
  const gain = muted ? 0 : panel * master;
  return {
    panelVolume: panel,
    masterVolume: master,
    muted,
    gain: Math.round(gain * 1000) / 1000,
    percent: Math.round(gain * 100),
    decibels: gain > 0 ? Math.round(20 * Math.log10(gain) * 10) / 10 : null,
  };
}

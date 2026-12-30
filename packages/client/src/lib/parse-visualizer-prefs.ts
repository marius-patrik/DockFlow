import {
  DEFAULT_VISUALIZER_PREFS,
  FFT_SIZES,
  VISUALIZER_MODES,
  type VisualizerMode,
  type VisualizerPrefs,
} from '@dockflow/plugin-music/functions/music-visualizer';

export function parseVisualizerPrefs(raw: string | null | undefined): VisualizerPrefs {
  if (!raw) return { ...DEFAULT_VISUALIZER_PREFS };
  try {
    const parsed = JSON.parse(raw) as Partial<VisualizerPrefs>;
    return {
      mode: VISUALIZER_MODES.includes(parsed.mode as VisualizerMode)
        ? (parsed.mode as VisualizerMode)
        : DEFAULT_VISUALIZER_PREFS.mode,
      fpsCap:
        typeof parsed.fpsCap === 'number' && Number.isFinite(parsed.fpsCap)
          ? Math.min(120, Math.max(0, Math.round(parsed.fpsCap)))
          : DEFAULT_VISUALIZER_PREFS.fpsCap,
      fftSize: FFT_SIZES.includes(parsed.fftSize as number)
        ? (parsed.fftSize as number)
        : DEFAULT_VISUALIZER_PREFS.fftSize,
      palette: parsed.palette === 'accent' ? 'accent' : 'artwork',
      notifyOnTrackChange: parsed.notifyOnTrackChange === true,
    };
  } catch {
    return { ...DEFAULT_VISUALIZER_PREFS };
  }
}

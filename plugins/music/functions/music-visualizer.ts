/**
 * Music slice 10 pure logic: visualizer modes/presets, spectrum bar
 * aggregation, level/beat measurement, artwork palette extraction,
 * waveform peaks, and per-track lyrics offset. No DOM/WebAudio here so
 * the panel canvas and the server waveform procedure share one engine.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export type VisualizerMode = 'spectrum' | 'waveform' | 'oscilloscope' | 'aurora' | 'ambient';

export const VISUALIZER_MODES: VisualizerMode[] = [
  'spectrum',
  'waveform',
  'oscilloscope',
  'aurora',
  'ambient',
];

export interface VisualizerPrefs {
  mode: VisualizerMode;
  /** frames-per-second cap; 0 = display rate */
  fpsCap: number;
  /** analyser FFT size (power of two, 512..8192) */
  fftSize: number;
  /** colour source: extracted artwork palette or theme accent */
  palette: 'artwork' | 'accent';
  notifyOnTrackChange: boolean;
}

export const DEFAULT_VISUALIZER_PREFS: VisualizerPrefs = {
  mode: 'spectrum',
  fpsCap: 60,
  fftSize: 2048,
  palette: 'artwork',
  notifyOnTrackChange: false,
};

export interface VisualizerPreset {
  id: string;
  mode: VisualizerMode;
  fpsCap: number;
  fftSize: number;
  palette: VisualizerPrefs['palette'];
}

export const VISUALIZER_PRESETS: VisualizerPreset[] = [
  { id: 'spectrum', mode: 'spectrum', fpsCap: 60, fftSize: 2048, palette: 'artwork' },
  { id: 'waveform', mode: 'waveform', fpsCap: 60, fftSize: 4096, palette: 'accent' },
  { id: 'oscilloscope', mode: 'oscilloscope', fpsCap: 60, fftSize: 2048, palette: 'accent' },
  { id: 'aurora', mode: 'aurora', fpsCap: 30, fftSize: 1024, palette: 'artwork' },
  { id: 'ambient', mode: 'ambient', fpsCap: 12, fftSize: 512, palette: 'artwork' },
];

export const FFT_SIZES = [512, 1024, 2048, 4096, 8192];

export interface ArtworkPalette {
  dominant: string;
  vibrant: string;
  muted: string;
  /** readable foreground on `dominant` */
  onDominant: string;
}

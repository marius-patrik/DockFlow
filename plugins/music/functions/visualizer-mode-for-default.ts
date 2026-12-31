/** music.visualizerDefault -> Now Playing visualizer mode (null = off). */
export function visualizerModeForDefault(value: string): 'spectrum' | 'waveform' | 'aurora' | null {
  if (value === 'off') return null;
  if (value === 'wave') return 'waveform';
  if (value === 'circles') return 'aurora';
  return 'spectrum';
}

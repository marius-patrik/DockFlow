import { normaliseChain } from './normalise-chain';
import type { VideoChainPreset } from './video-effects';

export function serialiseChainPreset(preset: VideoChainPreset): string {
  return JSON.stringify({
    name: preset.name.slice(0, 80) || 'Preset',
    entries: normaliseChain(preset.entries),
  });
}

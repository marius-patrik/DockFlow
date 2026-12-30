import { normaliseChain } from './normalise-chain';
import type { VideoChainEntry } from './video-effects';

export function chainToggleBypass(chain: VideoChainEntry[], id: string): VideoChainEntry[] {
  return normaliseChain(chain).map((entry) =>
    entry.id === id ? { ...entry, bypassed: !entry.bypassed } : entry,
  );
}

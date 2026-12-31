import { normaliseChain } from './normalise-chain';
import type { VideoChainEntry } from './video-effects';

export function chainRemove(chain: VideoChainEntry[], id: string): VideoChainEntry[] {
  return normaliseChain(chain).filter((entry) => entry.id !== id);
}

import { normaliseChain } from './normalise-chain';
import { EFFECT_BY_ID, type VideoChainEntry } from './video-effects';

export function chainAdd(chain: VideoChainEntry[], id: string): VideoChainEntry[] {
  const entries = normaliseChain(chain);
  if (!EFFECT_BY_ID.has(id) || entries.some((entry) => entry.id === id)) return entries;
  return [...entries, { id, bypassed: false }];
}

import { normaliseChain } from './normalise-chain';
import type { VideoChainEntry } from './video-effects';

/** Move one step; edges are a no-op, never a wrap. */
export function chainMove(
  chain: VideoChainEntry[],
  id: string,
  direction: 1 | -1,
): VideoChainEntry[] {
  const entries = normaliseChain(chain);
  const index = entries.findIndex((entry) => entry.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= entries.length) return entries;
  const next = [...entries];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved!);
  return next;
}

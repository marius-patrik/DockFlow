import { normalizePinnedPlacement } from '@/lib/normalize-pinned-placement';
import type { PinnedPlacement } from '@/lib/pinned-placement';
import { useSetting } from '@/lib/settings';

export function usePinnedPlacement(): PinnedPlacement {
  const value = useSetting<string>('general.pinnedPlacement');
  return normalizePinnedPlacement(value);
}

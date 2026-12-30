import { TILING_LAYOUTS, type TilingLayoutId } from '@/lib/window-manager/window-types';
import { applyTilingLayout } from './apply-tiling-layout';
import { windowsMeta } from './set-windows-meta';

export function cycleTilingLayout(): TilingLayoutId {
  const index = TILING_LAYOUTS.findIndex((entry) => entry.id === windowsMeta.tilingLayout);
  const next = TILING_LAYOUTS[(index + 1) % TILING_LAYOUTS.length]?.id ?? windowsMeta.tilingLayout;
  applyTilingLayout(next);
  return next;
}

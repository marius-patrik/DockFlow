import { applyTilingLayout } from './apply-tiling-layout';
import { windowsMeta } from './set-windows-meta';

export function equalizeSplits(): boolean {
  return applyTilingLayout(windowsMeta.tilingLayout);
}

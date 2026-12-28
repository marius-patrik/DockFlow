import { isTilingLayoutId, type TilingLayoutId } from './window-types';

/**
 * general.tilingLayout <-> window-manager tiling state.
 *
 * The setting and the workspace meta both name the active tiling
 * layout. Palette/overview commands apply a layout and write the
 * setting; editing the setting re-tiles. This pure decision keeps
 * the two from looping or rearranging a restored layout on startup:
 * only a setting value that changed since it was last observed, and
 * differs from the layout already applied, triggers a re-tile.
 */
export function tilingLayoutToApply(
  previousSetting: unknown,
  nextSetting: unknown,
  appliedLayout: TilingLayoutId,
): TilingLayoutId | null {
  if (!isTilingLayoutId(nextSetting)) return null;
  if (nextSetting === previousSetting) return null;
  if (nextSetting === appliedLayout) return null;
  return nextSetting;
}

import { clampDockDelay } from '@/lib/dock-rail/clamp-dock-delay';
import { resolveRailOverflow } from '@/lib/dock-rail/resolve-rail-overflow';
import { resolveDockSeparatorPlacement } from '@/lib/dock-recents/resolve-dock-separator-placement';
import { isPinnedDockAlign } from '@/lib/is-pinned-dock-align';
import { isPinnedDockPosition } from '@/lib/is-pinned-dock-position';
import type { PinnedDockAlign, PinnedDockPosition } from '@/lib/pinned-placement';
import { useSetting } from '@/lib/use-setting';

export function useDockSettings() {
  const positionSetting = useSetting<string>('general.pinnedDockPosition');
  const alignSetting = useSetting<string>('general.pinnedDockAlign');
  const offsetSetting = useSetting<number>('general.pinnedDockOffset');
  const sizeSetting = useSetting<number>('general.pinnedDockSize');
  const magnification = useSetting<boolean>('general.pinnedDockMagnification');
  const magnificationScale = useSetting<number>('general.pinnedDockMagnificationScale');
  const falloffSetting = useSetting<number>('general.pinnedDockMagnificationFalloff');
  const autoHide = useSetting<boolean>('general.pinnedDockAutoHide');
  const revealDelaySetting = useSetting<number>('general.pinnedDockAutoHideRevealDelay');
  const hideDelaySetting = useSetting<number>('general.pinnedDockAutoHideHideDelay');
  const railOverflowSetting = useSetting<string>('general.railOverflow');
  const dockLabels = useSetting<boolean>('general.pinnedDockShowLabels');
  const runningIndicator = useSetting<boolean>('general.pinnedDockRunningIndicator');
  const showSettings = useSetting<boolean>('general.pinnedDockShowSettings');
  const labels = useSetting<unknown>('general.activityBarLabels');
  const showRecents = useSetting<boolean>('general.pinnedDockShowRecents');
  const recentsCount = useSetting<number>('general.pinnedDockRecentsCount');
  const separator = useSetting<string>('general.pinnedDockSeparator');
  return {
    position: (isPinnedDockPosition(positionSetting)
      ? positionSetting
      : 'bottom') as PinnedDockPosition,
    align: (isPinnedDockAlign(alignSetting) ? alignSetting : 'center') as PinnedDockAlign,
    offset: typeof offsetSetting === 'number' ? Math.min(64, Math.max(0, offsetSetting)) : 4,
    size: typeof sizeSetting === 'number' ? Math.min(128, Math.max(16, sizeSetting)) : 44,
    magnification: magnification !== false,
    magnificationScale:
      typeof magnificationScale === 'number'
        ? Math.min(2.5, Math.max(1, magnificationScale))
        : 1.55,
    magnificationFalloff:
      typeof falloffSetting === 'number' ? Math.min(6, Math.max(0.5, falloffSetting)) : 2.2,
    autoHide: autoHide === true,
    revealDelay: clampDockDelay(revealDelaySetting),
    hideDelay: clampDockDelay(hideDelaySetting),
    railOverflow: resolveRailOverflow(railOverflowSetting),
    dockLabels: dockLabels === true,
    runningIndicator: runningIndicator !== false,
    showSettings: showSettings !== false,
    labels,
    showRecents: showRecents === true,
    recentsCount,
    separator: resolveDockSeparatorPlacement(separator),
  };
}

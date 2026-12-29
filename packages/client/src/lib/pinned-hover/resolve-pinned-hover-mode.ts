export type PinnedHoverMode = 'off' | 'preview' | 'jump-list' | 'both';

export interface PinnedHoverModeResolution {
  mode: PinnedHoverMode;
  preview: boolean;
  jumpList: boolean;
}

/**
 * `general.pinnedHoverPreview` junk repair: anything unrecognised is
 * stock (`off`, plain title tooltip).
 */
export function resolvePinnedHoverMode(value: unknown): PinnedHoverModeResolution {
  const mode: PinnedHoverMode =
    value === 'preview' || value === 'jump-list' || value === 'both' ? value : 'off';
  return {
    mode,
    preview: mode === 'preview' || mode === 'both',
    jumpList: mode === 'jump-list' || mode === 'both',
  };
}

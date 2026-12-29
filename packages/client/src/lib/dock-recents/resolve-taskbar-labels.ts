export type TaskbarLabelsMode = 'never' | 'always' | 'when-full';

/** Stored booleans from the old toggle resolve true->always, false->never. */
export function resolveTaskbarLabelsMode(value: unknown): TaskbarLabelsMode {
  if (value === true || value === 'always') return 'always';
  if (value === 'when-full') return 'when-full';
  return 'never';
}

/**
 * Windows combine behaviour: `when-full` shows labels while the
 * labelled buttons fit the bar and hides them once the bar is full.
 * Widths are estimates supplied by the surface (measured bar width,
 * per-button labelled pitch, space reserved for omnibar/account).
 */
export function taskbarLabelsVisible(input: {
  mode: unknown;
  itemCount: number;
  availableWidth: number;
  labelledPitch?: number;
  reservedWidth?: number;
}): boolean {
  const mode = resolveTaskbarLabelsMode(input.mode);
  if (mode === 'always') return true;
  if (mode === 'never') return false;
  const pitch = input.labelledPitch ?? 132;
  const reserved = input.reservedWidth ?? 220;
  if (!(input.availableWidth > 0)) return true;
  return input.itemCount * pitch + reserved <= input.availableWidth;
}

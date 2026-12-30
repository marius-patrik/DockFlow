import type { RepeatSpec } from './model';

export const defaultRepeat = (mode: RepeatSpec['mode'] = 'radial'): RepeatSpec => ({
  mode,
  count: 8,
  radius: 0,
  angle: mode === 'mirror' ? 90 : 360,
  rows: 3,
  columns: 3,
  spacingX: 24,
  spacingY: 24,
  mirrorOffset: 0,
});

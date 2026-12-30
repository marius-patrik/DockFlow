import type { ListLevelDef } from './lists';

export const lvl = (i: number, patch: Partial<ListLevelDef> = {}): ListLevelDef => ({
  format: `%${i + 1}.`,
  style: 'decimal',
  bullet: '•',
  bulletFont: 'Symbol',
  bulletSizePt: 11,
  bulletColour: '#000000',
  pictureBullet: null,
  indentCm: 0.63 * (i + 1),
  hangingCm: 0.63,
  follow: 'tab',
  linkedStyle: null,
  restartAfter: i === 0 ? null : i - 1,
  legal: false,
  ...patch,
});

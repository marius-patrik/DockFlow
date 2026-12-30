import { PREFERENCE_CATALOGUE } from './preferences';

export const preferenceFieldCount = (): number =>
  PREFERENCE_CATALOGUE.reduce((n, s) => n + s.fields.length, 0);

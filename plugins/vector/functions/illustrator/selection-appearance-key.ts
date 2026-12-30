import type { Appearance } from './model';
import { stripIds } from './selection-strip-ids';

export const appearanceKey = (a: Appearance): string => JSON.stringify(stripIds(a));

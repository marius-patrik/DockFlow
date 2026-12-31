import type { FnValue } from './sheet-functions-shared';

export const nums = (vs: FnValue[]) => vs.filter((v): v is number => typeof v === 'number');

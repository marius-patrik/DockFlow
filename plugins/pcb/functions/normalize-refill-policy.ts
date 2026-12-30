import type { ZoneRefillPolicy } from './zones';

export const normalizeRefillPolicy = (input: unknown): ZoneRefillPolicy => {
  const raw = (input ?? {}) as Partial<ZoneRefillPolicy>;
  return { refillOnSave: raw.refillOnSave === true, refillOnExport: raw.refillOnExport !== false };
};

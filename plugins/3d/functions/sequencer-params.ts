import { obj } from './sequencer-obj';

export const params = (value: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const [key, entry] of Object.entries(obj(value)).slice(0, 64)) {
    if (typeof entry === 'number' && Number.isFinite(entry)) out[key.slice(0, 64)] = entry;
  }
  return out;
};

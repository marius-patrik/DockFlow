import type { AltText } from './accessibility-model';

export function normalizeAltText(input: unknown): AltText {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    title: typeof raw.title === 'string' ? raw.title.trim().slice(0, 200) : '',
    description: typeof raw.description === 'string' ? raw.description.trim().slice(0, 1000) : '',
    decorative: raw.decorative === true,
  };
}

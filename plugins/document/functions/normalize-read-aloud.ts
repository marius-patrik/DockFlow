import type { ReadAloudSettings } from './review-session';
import { str } from './review-session-str';

export function normalizeReadAloud(raw: unknown): ReadAloudSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  const rate = Number(r.rate);
  return {
    rate: Number.isFinite(rate) ? Math.min(3, Math.max(0.5, rate)) : 1,
    voice: str(r.voice, 120),
    highlight: r.highlight === 'word' || r.highlight === 'none' ? r.highlight : 'sentence',
  };
}

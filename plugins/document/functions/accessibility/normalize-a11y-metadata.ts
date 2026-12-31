import type { A11yMetadata } from './accessibility-model';

export function normalizeA11yMetadata(input: unknown): A11yMetadata {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const text = (value: unknown, cap: number) =>
    typeof value === 'string' ? value.trim().slice(0, cap) : '';
  return {
    title: text(raw.title, 300),
    language: text(raw.language, 35),
    author: text(raw.author, 200),
  };
}

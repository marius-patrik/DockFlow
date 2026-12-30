import type { SymbolChooserState } from './schematic-symbols';

export function normalizeSymbolChooserState(raw: unknown): SymbolChooserState {
  const source = (raw ?? {}) as Partial<SymbolChooserState>;
  const clean = (value: unknown, cap: number) =>
    Array.isArray(value)
      ? [...new Set(value.filter((entry): entry is string => typeof entry === 'string'))].slice(
          0,
          cap,
        )
      : [];
  return { recents: clean(source.recents, 24), favourites: clean(source.favourites, 128) };
}

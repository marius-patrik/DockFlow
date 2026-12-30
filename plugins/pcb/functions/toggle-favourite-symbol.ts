import type { SymbolChooserState } from './schematic-symbols';

export function toggleFavouriteSymbol(
  state: SymbolChooserState,
  libId: string,
): SymbolChooserState {
  return {
    ...state,
    favourites: state.favourites.includes(libId)
      ? state.favourites.filter((entry) => entry !== libId)
      : [...state.favourites, libId],
  };
}

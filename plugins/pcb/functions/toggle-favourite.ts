import type { UsageState } from './library-manager';

export function toggleFavourite(state: UsageState, libId: string): UsageState {
  return {
    ...state,
    favourites: state.favourites.includes(libId)
      ? state.favourites.filter((id) => id !== libId)
      : [...state.favourites, libId],
  };
}

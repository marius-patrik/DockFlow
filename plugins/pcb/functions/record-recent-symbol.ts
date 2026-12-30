import type { SymbolChooserState } from './schematic-symbols';

export function recordRecentSymbol(state: SymbolChooserState, libId: string): SymbolChooserState {
  return {
    ...state,
    recents: [libId, ...state.recents.filter((entry) => entry !== libId)].slice(0, 24),
  };
}

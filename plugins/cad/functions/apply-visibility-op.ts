import type { CadVisibilityOp } from './viewport';
import type { CadViewportState } from './viewport-types';

export function applyVisibilityOp(state: CadViewportState, op: CadVisibilityOp): CadViewportState {
  switch (op.op) {
    case 'hide':
      return { ...state, hiddenIds: [...new Set([...state.hiddenIds, ...op.ids])] };
    case 'show':
      return { ...state, hiddenIds: state.hiddenIds.filter((id) => !op.ids.includes(id)) };
    case 'isolate':
      return { ...state, hiddenIds: op.allIds.filter((id) => !op.ids.includes(id)) };
    case 'show-all':
      return { ...state, hiddenIds: [] };
    case 'invert':
      return {
        ...state,
        hiddenIds: op.allIds.filter((id) => !state.hiddenIds.includes(id)),
      };
  }
}

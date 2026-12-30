import type { CadSelectionSetOp } from './viewport';
import type { CadViewportState } from './viewport-types';

export function applySelectionSetOp(
  state: CadViewportState,
  op: CadSelectionSetOp,
): CadViewportState {
  switch (op.op) {
    case 'save':
      return {
        ...state,
        selectionSets: [
          ...state.selectionSets.filter((set) => set.id !== op.id),
          {
            id: op.id,
            name: op.name.slice(0, 120) || 'Set',
            memberIds: [...new Set(op.memberIds)],
          },
        ].slice(-100),
      };
    case 'add':
      return {
        ...state,
        selectionSets: state.selectionSets.map((set) =>
          set.id === op.id
            ? { ...set, memberIds: [...new Set([...set.memberIds, ...op.memberIds])] }
            : set,
        ),
      };
    case 'remove':
      return {
        ...state,
        selectionSets: state.selectionSets.map((set) =>
          set.id === op.id
            ? { ...set, memberIds: set.memberIds.filter((id) => !op.memberIds.includes(id)) }
            : set,
        ),
      };
    case 'delete':
      return { ...state, selectionSets: state.selectionSets.filter((s) => s.id !== op.id) };
  }
}

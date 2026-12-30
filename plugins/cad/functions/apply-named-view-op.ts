import type { CadNamedViewOp } from './viewport';
import type { CadCameraPose, CadNamedView, CadViewportState } from './viewport-types';

export function applyNamedViewOp(
  state: CadViewportState,
  op: CadNamedViewOp,
): { state: CadViewportState; recalled?: CadCameraPose } {
  switch (op.op) {
    case 'save': {
      const view: CadNamedView = {
        id: op.id,
        name: op.name.slice(0, 120) || 'View',
        pose: state.pose,
        workspace: op.workspace ?? 'design',
      };
      const namedViews = [...state.namedViews.filter((entry) => entry.id !== op.id), view].slice(
        -100,
      );
      return { state: { ...state, namedViews } };
    }
    case 'update':
      return {
        state: {
          ...state,
          namedViews: state.namedViews.map((entry) =>
            entry.id === op.id ? { ...entry, pose: state.pose } : entry,
          ),
        },
      };
    case 'delete':
      return {
        state: { ...state, namedViews: state.namedViews.filter((e) => e.id !== op.id) },
      };
    case 'recall': {
      const view = state.namedViews.find((entry) => entry.id === op.id);
      if (!view) return { state };
      return { state: { ...state, pose: view.pose }, recalled: view.pose };
    }
    case 'set-home':
      return { state: { ...state, homePose: state.pose } };
  }
}

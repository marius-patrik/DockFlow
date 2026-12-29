import { PANEL_IDS, type PanelId } from '@/lib/layout/panel-ids';
import type { PanelStateKind } from './panel-state-kinds';
import { stateSurfaceFor } from './state-surface-for';

/**
 * The UX §3 state matrix kinds: every panel designs for each of these.
 * (Partial-failure and conflict are operation states, covered by their
 * own shared surfaces in `stateSurfaceFor`.)
 */
export const STATE_MATRIX_KINDS: readonly PanelStateKind[] = [
  'empty',
  'loading',
  'error',
  'success',
  'offline',
  'signed-out',
  'no-permission',
  'too-large',
  'corrupt',
];

/** One designed cell of the matrix: a panel in one state. */
export interface PanelStateCell {
  panelId: PanelId;
  kind: PanelStateKind;
  /** Shared surface that renders this state for this panel. */
  surface: string;
  /** What the user can do from that surface. */
  recovery: string;
}

/**
 * The full panel × state matrix, total by construction: every
 * registered panel crossed with every matrix kind, each cell resolving
 * to the shared surface for its state. The registry wraps every panel
 * in the error boundary and loading skeleton, and panels adopt the
 * remaining shared surfaces, so no cell is undesigned. Rendered as
 * screenshot evidence by `.dev/scripts/state-matrix-specimen.ts`.
 */
export function panelStateMatrix(): PanelStateCell[] {
  return PANEL_IDS.flatMap((panelId) =>
    STATE_MATRIX_KINDS.map((kind) => {
      const { surface, recovery } = stateSurfaceFor(kind);
      return { panelId, kind, surface, recovery };
    }),
  );
}

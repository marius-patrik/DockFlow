/**
 * Layout store sync + persistence: dock-area state mirror, syncStore, blob capture, save/schedule. Split from layout.ts.
 */
/**
 * Main-area emptiness + edge slot geometry, mirrored for the shell
 * overlays (App.tsx) via useSyncExternalStore. This cannot ride on the
 * Zustand store's panelIds: that list is every panel (sidebar indicators
 * need it), so "tabs only in an edge area" looked like a non-empty main
 * area and the empty-workspace hint vanished. mainEmpty therefore keys
 * on grid-location panels only (edge/floating panels don't count).
 * The slot sizes are each edge group's visible slot size along its
 * axis — expanded size, collapsed-strip size, or 0 when hidden — so
 * the hint card can be inset to the exact main slot in every state.
 */
export interface DockAreaState {
  mainEmpty: boolean;
  /** Either edge area maximised (empty-workspace hint must yield). */
  secondaryMaximized: boolean;
  secondarySlotSize: number;
  secondarySidebarSlotSize: number;
}

export const dockAreaListeners = new Set<() => void>();

export type TabBarPosition = 'top' | 'bottom' | 'left' | 'right';

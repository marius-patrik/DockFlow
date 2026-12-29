import type { PanelStateKind } from './panel-state-kinds';

/** The shared surface that renders one panel state (UX §3 state matrix). */
export interface StateSurface {
  kind: PanelStateKind;
  /** Shared component or helper every panel uses for this state. */
  surface: string;
  /** What the user can do from that surface. */
  recovery: string;
}

const SURFACES: Record<PanelStateKind, Omit<StateSurface, 'kind'>> = {
  empty: { surface: 'TeachEmptyState', recovery: 'primary + secondary action, shortcut hint' },
  loading: { surface: 'PanelSkeleton', recovery: 'stage label, cancel, >10s explanation' },
  error: { surface: 'PanelError + PanelErrorBoundary', recovery: 'retry, details, copy report' },
  success: {
    surface: 'success toast (buildSuccessToast)',
    recovery: 'undo action when reversible',
  },
  offline: { surface: 'ConnectionBanner + StaleDataBadge', recovery: 'queued sync on reconnect' },
  'signed-out': { surface: 'SignInRequired', recovery: 'inline sign-in, local work continues' },
  'no-permission': { surface: 'PanelError', recovery: 'plain cause + exact recovery action' },
  'too-large': { surface: 'PanelError', recovery: 'size limit named + smaller-file action' },
  corrupt: { surface: 'PanelErrorBoundary', recovery: 'retry panel, copy report, shell survives' },
  'partial-failure': {
    surface: 'reportBatchOutcome',
    recovery: 'per-item results + retry failed only',
  },
  conflict: { surface: 'ConflictChooser', recovery: 'both versions shown, user chooses' },
};

export function stateSurfaceFor(kind: PanelStateKind): StateSurface {
  return { kind, ...SURFACES[kind] };
}

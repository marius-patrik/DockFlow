import { Inbox } from 'lucide-react';
import { PanelEmpty, PanelError, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { ConflictChooser } from '@/components/panel-states/ConflictChooser';
import { StaleDataBadge } from '@/components/panel-states/StaleDataBadge';
import { TeachEmptyState } from '@/components/panel-states/TeachEmptyState';
import { PANEL_STATE_KINDS } from '@/lib/panel-states/panel-state-kinds';
import { stateSurfaceFor } from '@/lib/panel-states/state-surface-for';

/**
 * State matrix gallery (UX §3): every panel state on its shared
 * surface, in one place — the design-system reference and the
 * screenshot evidence surface for the matrix.
 */
export function PanelStateGallery() {
  const noop = () => undefined;
  const surfaces: Record<string, import('react').ReactNode> = {
    empty: (
      <TeachEmptyState
        icon={<Inbox />}
        title="Nothing here yet"
        purpose="Create the first item, or import existing work."
        primary={{ label: 'Create', onAction: noop }}
        secondary={{ label: 'Import', onAction: noop }}
        shortcutHint="⌘N"
      />
    ),
    loading: <PanelLoading layout="list" label="Loading items…" stage="Loading items…" />,
    error: (
      <PanelError
        title="This panel could not load"
        error={new Error('Example failure')}
        onRetry={noop}
      />
    ),
    success: (
      <PanelEmpty
        kind="done"
        title="Saved"
        description="Quiet confirmation; destructive success offers Undo."
        primary={{ label: 'Undo', onAction: noop }}
      />
    ),
    offline: (
      <div className="flex flex-col items-start gap-2 p-4">
        <p className="text-sm font-medium">You are offline</p>
        <p className="text-sm text-muted-foreground">
          Local panels keep working; sync resumes on reconnect.
        </p>
        <StaleDataBadge updatedAt={Date.now() - 2 * 60 * 60_000} />
      </div>
    ),
    'signed-out': <SignInRequired />,
    'no-permission': (
      <PanelError
        title="No permission"
        error={new Error('The host owner has not granted host access to this account.')}
        onRetry={noop}
      />
    ),
    'too-large': (
      <PanelError
        title="File too large"
        error={new Error('This file exceeds the size limit. Choose a smaller file.')}
        onRetry={noop}
      />
    ),
    corrupt: (
      <PanelError
        title="Panel crashed"
        error={new Error('Example corrupt state; the shell survives.')}
        onRetry={noop}
      />
    ),
    'partial-failure': (
      <PanelEmpty
        kind="no-results"
        title="3 of 5 imported"
        description="Each failed item is named with its error; retry re-runs only the failures."
        primary={{ label: 'Retry failed', onAction: noop }}
      />
    ),
    conflict: (
      <ConflictChooser
        title="Settings changed in two places"
        mineSummary="editor.fontSize: 15"
        theirsSummary="editor.fontSize: 13"
        onChoose={noop}
      />
    ),
  };
  return (
    <div className="grid gap-4" data-state-gallery>
      {PANEL_STATE_KINDS.map((kind) => {
        const surface = stateSurfaceFor(kind);
        return (
          <section key={kind} data-state-kind={kind} className="grid gap-1">
            <p className="text-sm font-medium">
              {kind} — {surface.surface}
            </p>
            <p className="text-xs text-muted-foreground">{surface.recovery}</p>
            <div className="min-h-40 overflow-hidden rounded-lg border border-border">
              {surfaces[kind]}
            </div>
          </section>
        );
      })}
    </div>
  );
}

import { Component, type ReactNode } from 'react';
import { Button } from './ui/button';

/**
 * Root error boundary: a render crash anywhere in the shell shows a
 * visible failure state with the error and a reload affordance —
 * never a silent black screen (native first run proved how
 * undiagnosable that is). Deliberately dependency-light (no i18n;
 * only the DockFlow Button): it must render even when the failure
 * is in those layers.
 * The error also goes to the console, which the native shell
 * surfaces in its log/devtools.
 */
export class RootErrorBoundary extends Component<
  { children?: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('[dockflow] root render failed:', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          padding: '2rem',
          // Lifted off the (pure-black) theme background so the failure
          // state is visible even when the theme itself is the problem.
          background: 'color-mix(in oklch, var(--background) 82%, var(--foreground))',
          color: 'var(--foreground)',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ maxWidth: '36rem', display: 'grid', gap: '1rem' }}>
          <p style={{ fontSize: '1.25rem', fontWeight: 600, margin: 0 }}>
            Dockflow failed to start
          </p>
          <p style={{ margin: 0, lineHeight: 1.5 }}>
            The interface crashed while loading. Reloading usually recovers; if it keeps happening,
            the error below is the report to share.
          </p>
          <pre
            style={{
              margin: 0,
              padding: '0.75rem',
              overflow: 'auto',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: '0.5rem',
              fontSize: '0.8125rem',
            }}
          >
            {this.state.error.message}
          </pre>
          <div>
            <Button type="button" onClick={() => window.location.reload()}>
              Reload Dockflow
            </Button>
          </div>
        </div>
      </div>
    );
  }
}

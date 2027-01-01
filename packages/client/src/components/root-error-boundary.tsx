import { Component, type ReactNode } from 'react';

/**
 * Root error boundary: a render crash anywhere in the shell shows a
 * visible failure state with the error and a reload affordance —
 * never a silent black screen (native first run proved how
 * undiagnosable that is). Deliberately dependency-light (no i18n, no
 * UI kit): it must render even when the failure is in those layers.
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
          <h1 style={{ fontSize: '1.25rem', margin: 0 }}>Dockflow failed to start</h1>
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
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: '0.5rem 1rem',
                borderRadius: '0.5rem',
                border: '1px solid var(--border)',
                background: 'var(--primary)',
                color: 'var(--primary-foreground)',
                cursor: 'pointer',
              }}
            >
              Reload Dockflow
            </button>
          </div>
        </div>
      </div>
    );
  }
}

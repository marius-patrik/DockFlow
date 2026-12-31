import { createElement, Suspense } from 'react';
import { PanelErrorBoundary } from '@/components/PanelStates';
import type { PanelSource } from './panel-registry';
import { lazyComponent } from './panel-registry-lazy-component';

/** Lazy panel content: error boundary plus instant skeleton (not a
 * blank/text-only wait) while the panel chunk loads; the label stays
 * for screen readers. */
export function LazyPanelContent({
  source,
  panelProps,
}: {
  source: PanelSource;
  panelProps: Record<string, unknown>;
}) {
  const label = source.loadingLabel;
  return createElement(
    PanelErrorBoundary,
    { label: label.replace(/^Loading |…$/g, '') },
    createElement(
      Suspense,
      {
        fallback: createElement(
          'div',
          { className: 'flex h-full flex-col gap-3 p-4', role: 'status', 'aria-label': label },
          createElement('div', { className: 'h-4 w-40 animate-pulse rounded-md bg-muted' }),
          createElement('div', {
            className: 'min-h-0 flex-1 animate-pulse rounded-md bg-muted',
          }),
          createElement('p', { className: 'shrink-0 text-sm text-muted-foreground' }, label),
        ),
      },
      createElement(lazyComponent(source.loader), panelProps),
    ),
  );
}

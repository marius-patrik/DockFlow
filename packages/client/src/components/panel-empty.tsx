import type { ReactNode } from 'react';
import { EmptyState } from '@/components/hairline/empty-state';
import { Kbd } from '@/components/ui/kbd';
import { type EmptyStateKind, emptyStateScene } from '@/lib/panel-states/empty-state-scene';

/**
 * Shared empty state: the scene illustration draws in the theme's own
 * colours (UX §14), so every profile gets art in its visual language
 * from one consistent stroke/colour system. Pick the scene by why the
 * panel is empty: inbox nothing yet, search no results, done all
 * complete, offline can't connect, chart no data.
 */
export function PanelEmpty({
  kind,
  title,
  description,
  shortcutHint,
  children,
}: {
  kind?: EmptyStateKind | undefined;
  title: string;
  description?: string | undefined;
  /** Keyboard shortcut that performs the primary action, e.g. "⌘N". */
  shortcutHint?: string | undefined;
  children?: ReactNode | undefined;
}) {
  return (
    <div data-panel-state className="flex h-full items-center justify-center overflow-auto">
      <EmptyState scene={emptyStateScene(kind)} title={title} description={description}>
        {children}
        {shortcutHint ? <Kbd>{shortcutHint}</Kbd> : null}
      </EmptyState>
    </div>
  );
}

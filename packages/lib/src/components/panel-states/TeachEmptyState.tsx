import type { ReactNode } from 'react';
import {
  buildEmptyStateModel,
  type EmptyStateActionModel,
} from '../../panel-states/build-empty-state-model';
import { Button } from '../ui/button';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '../ui/empty';
import { Kbd } from '../ui/kbd';
} from '@dockflow/lib/components/ui/empty';
import { Kbd } from '@dockflow/lib/components/ui/kbd';
import {
  buildEmptyStateModel,
  type EmptyStateActionModel,
} from '@dockflow/lib/panel-states/build-empty-state-model';
import type { ReactNode } from 'react';

/**
 * Teaching empty state (UX §3): icon, one-line purpose, primary and
 * secondary actions and a shortcut hint — the same shadcn `empty`
 * surface in every panel, copy per panel.
 */
export function TeachEmptyState(props: {
  icon: ReactNode;
  title: string;
  purpose: string;
  primary: EmptyStateActionModel;
  secondary?: EmptyStateActionModel | undefined;
  shortcutHint?: string | undefined;
}) {
  const model = buildEmptyStateModel(props);
  return (
    <Empty className="h-full" data-panel-state="empty">
      <EmptyHeader>
        <EmptyMedia variant="icon">{props.icon}</EmptyMedia>
        <EmptyTitle>{model.title}</EmptyTitle>
        <EmptyDescription>{model.purpose}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button size="sm" onClick={model.primary.onAction}>
            {model.primary.label}
          </Button>
          {model.secondary ? (
            <Button size="sm" variant="outline" onClick={model.secondary.onAction}>
              {model.secondary.label}
            </Button>
          ) : null}
          {model.shortcutHint ? <Kbd>{model.shortcutHint}</Kbd> : null}
        </div>
      </EmptyContent>
    </Empty>
  );
}

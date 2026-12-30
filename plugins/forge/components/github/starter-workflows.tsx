import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Button } from '@dockflow/lib/components/ui/button';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { useTRPC } from '@dockflow/lib/trpc';
import { useQuery } from '@tanstack/react-query';
import { FileCode2, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { splitRepo } from './split-repo';
import type { WorkflowDraft } from './workflow-file';

/** Starter-workflow catalogue with one-click create (opens the editor). */
export function StarterWorkflows({
  fullName,
  onPick,
}: {
  fullName: string;
  onPick: (draft: WorkflowDraft) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const base = splitRepo(fullName);
  const starters = useQuery(trpc.integrations.githubStarterWorkflows.queryOptions(base));
  const [category, setCategory] = useState<string | null>(null);
  const categories = [null, ...new Set((starters.data?.items ?? []).map((item) => item.category))];
  const visible = (starters.data?.items ?? []).filter(
    (item) => category === null || item.category === category,
  );
  return (
    <div className="grid gap-1.5 px-2 py-1">
      <div className="flex flex-wrap items-center gap-1">
        {categories.map((name) => (
          <Button
            key={name ?? 'all'}
            size="sm"
            variant={category === name ? 'secondary' : 'ghost'}
            onClick={() => setCategory(name)}
          >
            {name ?? t('repository.actions.all')}
          </Button>
        ))}
        <Button
          size="sm"
          variant="outline"
          className="ms-auto"
          onClick={() =>
            onPick({
              path: '.github/workflows/blank.yml',
              yaml: 'name: Blank\non:\n  workflow_dispatch:\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: echo Hello\n',
              isNew: true,
            })
          }
        >
          <Plus className="size-3.5" /> {t('repository.actions.blankWorkflow')}
        </Button>
      </div>
      {starters.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : starters.isError ? (
        <PanelError title={t('repository.actions.couldNotLoadStarters')} error={starters.error} />
      ) : (
        <div className="grid gap-0.5 sm:grid-cols-2">
          {visible.map((starter) => (
            <div
              key={starter.id}
              className="flex min-w-0 items-start gap-2 rounded-md px-2 py-1.5 hover:bg-accent"
            >
              <FileCode2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{starter.name}</span>
                <span className="block text-xs text-muted-foreground">{starter.description}</span>
                <span className="block truncate font-mono text-caption text-muted-foreground">
                  {starter.path}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={starter.exists}
                onClick={() => onPick({ path: starter.path, yaml: starter.yaml, isNew: true })}
              >
                {starter.exists ? t('repository.actions.exists') : t('repository.actions.use')}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

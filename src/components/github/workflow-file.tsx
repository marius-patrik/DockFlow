import { useMutation, useQuery } from '@tanstack/react-query';
import { FileCode2, Plus } from 'lucide-react';
import { useState } from 'react';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { summariseWorkflowYaml, validateWorkflowYaml } from '@/lib/github-actions';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast, relativeTime, splitRepo, useInvalidateGitHub } from './shared';

export interface WorkflowDraft {
  path: string;
  yaml: string;
  sha?: string | undefined;
  isNew: boolean;
}

/**
 * Workflow file view/edit dialog: YAML with live name/triggers/jobs
 * summary and shape problems, committed through
 * githubSaveWorkflowFile (server re-validates). Used for existing
 * workflows, starter workflows and blank new workflows.
 */
export function WorkflowFileDialog({
  fullName,
  defaultBranch,
  draft,
  onClose,
}: {
  fullName: string;
  defaultBranch: string;
  draft: WorkflowDraft | null;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const [path, setPath] = useState('');
  const [yaml, setYaml] = useState('');
  const [message, setMessage] = useState('');
  const [seededFor, setSeededFor] = useState<string | null>(null);

  const existing = useQuery({
    ...trpc.integrations.githubWorkflowFile.queryOptions({
      ...base,
      path: draft?.path ?? '.github/workflows/ci.yml',
      ref: defaultBranch,
    }),
    enabled: draft !== null && !draft.isNew,
  });

  const seedKey = draft ? `${draft.path}:${draft.isNew}` : null;
  if (draft && seedKey !== seededFor && (draft.isNew || existing.data)) {
    setSeededFor(seedKey);
    setPath(draft.path);
    setYaml(draft.isNew ? draft.yaml : (existing.data?.yaml ?? ''));
    setMessage(
      draft.isNew
        ? `Create ${draft.path.split('/').at(-1)} workflow`
        : `Update ${draft.path.split('/').at(-1)} workflow`,
    );
  }
  if (!draft && seededFor !== null) setSeededFor(null);

  const save = useMutation(
    trpc.integrations.githubSaveWorkflowFile.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: `Workflow saved to ${data.path}` });
        invalidate();
        onClose();
      },
      onError: githubErrorToast('Could not save workflow'),
    }),
  );

  const summary = summariseWorkflowYaml(yaml);
  const problems = yaml ? validateWorkflowYaml(yaml) : [];
  const pathValid = /^\.github\/workflows\/[A-Za-z0-9_.-]+\.ya?ml$/.test(path.trim());

  return (
    <Dialog open={draft !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {draft?.isNew ? 'New workflow' : `Workflow ${draft?.path.split('/').at(-1) ?? ''}`}
          </DialogTitle>
        </DialogHeader>
        {draft && !draft.isNew && existing.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : draft && !draft.isNew && existing.isError ? (
          <PanelError title="Could not load workflow file" error={existing.error} />
        ) : (
          <div className="grid gap-2">
            <div className="grid gap-1 text-xs">
              Path
              <Input
                value={path}
                onChange={(event) => setPath(event.target.value)}
                disabled={!draft?.isNew}
                className="font-mono"
              />
              {!pathValid ? (
                <span className="text-destructive">
                  Path must be .github/workflows/&lt;name&gt;.yml
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{summary.name ?? 'Unnamed'}</span>
              {summary.triggers.map((trigger) => (
                <Badge key={trigger} variant="outline" className="px-1.5 text-[10px]">
                  on: {trigger}
                </Badge>
              ))}
              {summary.jobs.map((job) => (
                <Badge key={job} variant="secondary" className="px-1.5 text-[10px]">
                  job: {job}
                </Badge>
              ))}
            </div>
            <Textarea
              value={yaml}
              onChange={(event) => setYaml(event.target.value)}
              rows={18}
              spellCheck={false}
              className="font-mono text-xs"
              aria-label="Workflow YAML"
            />
            {problems.map((problem) => (
              <p key={problem} className="text-xs text-destructive">
                {problem}
              </p>
            ))}
            <div className="grid gap-1 text-xs">
              Commit message
              <Input value={message} onChange={(event) => setMessage(event.target.value)} />
            </div>
            <p className="text-xs text-muted-foreground">
              Commits to {defaultBranch}. Saving a workflow file needs the workflow permission on
              the GitHub token.
            </p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={
              save.isPending || !pathValid || problems.length > 0 || !message.trim() || !yaml.trim()
            }
            onClick={() =>
              save.mutate({
                ...base,
                path: path.trim(),
                yaml,
                message: message.trim(),
                branch: defaultBranch,
                sha: draft?.isNew ? undefined : existing.data?.sha,
              })
            }
          >
            {save.isPending ? 'Saving…' : draft?.isNew ? 'Create workflow' : 'Save workflow'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Starter-workflow catalogue with one-click create (opens the editor). */
export function StarterWorkflows({
  fullName,
  onPick,
}: {
  fullName: string;
  onPick: (draft: WorkflowDraft) => void;
}) {
  const trpc = useTRPC();
  const base = splitRepo(fullName);
  const starters = useQuery(trpc.integrations.githubStarterWorkflows.queryOptions(base));
  const [category, setCategory] = useState('All');
  const categories = ['All', ...new Set((starters.data?.items ?? []).map((item) => item.category))];
  const visible = (starters.data?.items ?? []).filter(
    (item) => category === 'All' || item.category === category,
  );
  return (
    <div className="grid gap-1.5 px-2 py-1">
      <div className="flex flex-wrap items-center gap-1">
        {categories.map((name) => (
          <Button
            key={name}
            size="sm"
            variant={category === name ? 'secondary' : 'ghost'}
            onClick={() => setCategory(name)}
          >
            {name}
          </Button>
        ))}
        <Button
          size="sm"
          variant="outline"
          className="ml-auto"
          onClick={() =>
            onPick({
              path: '.github/workflows/blank.yml',
              yaml: 'name: Blank\non:\n  workflow_dispatch:\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: echo Hello\n',
              isNew: true,
            })
          }
        >
          <Plus className="size-3.5" /> Blank workflow
        </Button>
      </div>
      {starters.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : starters.isError ? (
        <PanelError title="Could not load starter workflows" error={starters.error} />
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
                <span className="block truncate font-mono text-[11px] text-muted-foreground">
                  {starter.path}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={starter.exists}
                onClick={() => onPick({ path: starter.path, yaml: starter.yaml, isNew: true })}
              >
                {starter.exists ? 'Exists' : 'Use'}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Usage/billing minutes over the most recent completed runs. */
export function ActionsUsage({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const base = splitRepo(fullName);
  const [runs, setRuns] = useState(30);
  const usage = useQuery(trpc.integrations.githubActionsUsage.queryOptions({ ...base, runs }));
  return (
    <div className="grid gap-1.5 px-2 py-1">
      <div className="flex flex-wrap items-center gap-1">
        {[10, 30, 50].map((count) => (
          <Button
            key={count}
            size="sm"
            variant={runs === count ? 'secondary' : 'ghost'}
            onClick={() => setRuns(count)}
          >
            Last {count} runs
          </Button>
        ))}
      </div>
      {usage.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : usage.isError ? (
        <PanelError title="Could not load Actions usage" error={usage.error} />
      ) : usage.data.runs === 0 ? (
        <p className="text-sm text-muted-foreground">No completed workflow runs yet.</p>
      ) : (
        <>
          <p className="text-sm">
            <span className="font-medium">{usage.data.billableMinutes} billable minutes</span>{' '}
            <span className="text-muted-foreground">
              · {usage.data.jobMinutes} job minutes across {usage.data.jobs} jobs in{' '}
              {usage.data.runs} completed runs
              {usage.data.windowFrom ? ` since ${relativeTime(usage.data.windowFrom)}` : ''}
            </span>
          </p>
          <div className="grid gap-0.5">
            {usage.data.byOs.map((row) => (
              <div key={row.os} className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant="outline" className="px-1.5 text-[10px] capitalize">
                  {row.os}
                </Badge>
                <span className="text-muted-foreground">
                  {row.jobs} jobs · {row.jobMinutes} job minutes · {row.billableMinutes} billable
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {usage.data.private
              ? 'Billable minutes: each job rounded up, Linux 1x / Windows 2x / macOS 10x; self-hosted runners are free. Included minutes and overage pricing live in the account billing settings.'
              : 'This is a public repository: GitHub-hosted runners are free, so billable minutes are shown for scale only. Self-hosted runners are always free.'}
          </p>
          {usage.data.conclusions.length ? (
            <p className="text-xs text-muted-foreground">
              Conclusions:{' '}
              {usage.data.conclusions.map((row) => `${row.conclusion} ${row.count}`).join(' · ')}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

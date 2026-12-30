import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { useMutation, useQuery } from '@tanstack/react-query';
import { FileCode2, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { summariseWorkflowYaml } from '../../functions/summarise-workflow-yaml';
import { validateWorkflowYaml } from '../../functions/validate-workflow-yaml';
import { getForgeHost } from '../forge-host/get-forge-host';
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
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const [path, setPath] = useState('');
  const [yaml, setYaml] = useState('');
  const [message, setMessage] = useState('');
  const [seededFor, setSeededFor] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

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
    setSubmitted(false);
    setSeededFor(seedKey);
    setPath(draft.path);
    setYaml(draft.isNew ? draft.yaml : (existing.data?.yaml ?? ''));
    setMessage(
      draft.isNew
        ? t('repository.actions.createWorkflowMessage', { file: draft.path.split('/').at(-1) })
        : t('repository.actions.updateWorkflowMessage', { file: draft.path.split('/').at(-1) }),
    );
  }
  if (!draft && seededFor !== null) setSeededFor(null);

  const save = useMutation(
    trpc.integrations.githubSaveWorkflowFile.mutationOptions({
      onSuccess: (data) => {
        toast.add({ title: t('repository.actions.workflowSavedTo', { path: data.path }) });
        invalidate();
        onClose();
      },
      onError: githubErrorToast(t('repository.actions.couldNotSaveWorkflow')),
    }),
  );

  const summary = summariseWorkflowYaml(yaml);
  const problems = yaml ? validateWorkflowYaml(yaml) : [];
  const pathValid = /^\.github\/workflows\/[A-Za-z0-9_.-]+\.ya?ml$/.test(path.trim());
  const validate = () =>
    collectFormErrors([
      {
        fieldId: 'github-workflow-path',
        label: t('repository.actions.path'),
        message: pathValid
          ? null
          : path.trim()
            ? t('repository.actions.pathMustBe')
            : t('formFieldRequired'),
      },
      {
        fieldId: 'github-workflow-yaml',
        label: t('repository.actions.workflowYaml'),
        message: !yaml.trim()
          ? t('formFieldRequired')
          : problems.length > 0
            ? problems.join(' ')
            : null,
      },
      {
        fieldId: 'github-workflow-message',
        label: t('repository.actions.commitMessage'),
        message: message.trim() ? null : t('formFieldRequired'),
      },
    ]);
  const formErrors = submitted ? validate() : [];
  const pathError = formErrors.find((e) => e.fieldId === 'github-workflow-path');
  const yamlError = formErrors.find((e) => e.fieldId === 'github-workflow-yaml');
  const messageError = formErrors.find((e) => e.fieldId === 'github-workflow-message');
  const submitSave = () => {
    setSubmitted(true);
    const first = validate()[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    save.mutate({
      ...base,
      path: path.trim(),
      yaml,
      message: message.trim(),
      branch: defaultBranch,
      sha: draft?.isNew ? undefined : existing.data?.sha,
    });
  };

  return (
    <Dialog open={draft !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {draft?.isNew
              ? t('repository.actions.newWorkflow')
              : t('repository.actions.workflowNamed', {
                  name: draft?.path.split('/').at(-1) ?? '',
                })}
          </DialogTitle>
        </DialogHeader>
        {draft && !draft.isNew && existing.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : draft && !draft.isNew && existing.isError ? (
          <PanelError
            title={t('repository.actions.couldNotLoadWorkflowFile')}
            error={existing.error}
          />
        ) : (
          <div className="grid gap-2">
            <FormErrorSummary errors={formErrors} />
            <div className="grid gap-1 text-xs">
              <label htmlFor="github-workflow-path">
                {t('repository.actions.path')}
                <RequiredMark />
              </label>
              <Input
                id="github-workflow-path"
                value={path}
                onChange={(event) => setPath(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    submitSave();
                  }
                }}
                disabled={!draft?.isNew}
                className="font-mono"
                aria-required="true"
                aria-invalid={!!pathError}
                aria-describedby={pathError ? 'github-workflow-path-error' : undefined}
              />
              {pathError ? (
                <span id="github-workflow-path-error" className="text-destructive">
                  {pathError.message}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {summary.name ?? t('repository.actions.unnamed')}
              </span>
              {summary.triggers.map((trigger) => (
                <Badge key={trigger} variant="outline" className="px-1.5 text-mini">
                  {t('repository.actions.onTrigger', { trigger })}
                </Badge>
              ))}
              {summary.jobs.map((job) => (
                <Badge key={job} variant="secondary" className="px-1.5 text-mini">
                  {t('repository.actions.jobNamed', { job })}
                </Badge>
              ))}
            </div>
            <div className="grid gap-1 text-xs">
              <label htmlFor="github-workflow-yaml">
                {t('repository.actions.workflowYaml')}
                <RequiredMark />
              </label>
              <Textarea
                id="github-workflow-yaml"
                value={yaml}
                onChange={(event) => setYaml(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                    event.preventDefault();
                    submitSave();
                  }
                }}
                rows={18}
                spellCheck={false}
                className="font-mono text-xs"
                aria-required="true"
                aria-invalid={!!yamlError}
                aria-describedby={yamlError ? 'github-workflow-yaml-error' : undefined}
              />
              {yamlError ? (
                <span id="github-workflow-yaml-error" className="text-destructive">
                  {yamlError.message}
                </span>
              ) : null}
            </div>
            <div className="grid gap-1 text-xs">
              <label htmlFor="github-workflow-message">
                {t('repository.actions.commitMessage')}
                <RequiredMark />
              </label>
              <Input
                id="github-workflow-message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    submitSave();
                  }
                }}
                aria-required="true"
                aria-invalid={!!messageError}
                aria-describedby={messageError ? 'github-workflow-message-error' : undefined}
              />
              {messageError ? (
                <span id="github-workflow-message-error" className="text-destructive">
                  {messageError.message}
                </span>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              {t('repository.actions.commitsTo', { branch: defaultBranch })}
            </p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.actions.cancel')}
          </Button>
          <Button disabled={save.isPending} onClick={submitSave}>
            {save.isPending
              ? t('repository.saving')
              : draft?.isNew
                ? t('repository.actions.createWorkflow')
                : t('repository.actions.saveWorkflow')}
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
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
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

/** Usage/billing minutes over the most recent completed runs. */
export function ActionsUsage({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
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
            {t('repository.actions.lastRuns', { count })}
          </Button>
        ))}
      </div>
      {usage.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : usage.isError ? (
        <PanelError title={t('repository.actions.couldNotLoadUsage')} error={usage.error} />
      ) : usage.data.runs === 0 ? (
        <p className="text-sm text-muted-foreground">{t('repository.actions.noCompletedRuns')}</p>
      ) : (
        <>
          <p className="text-sm">
            <span className="font-medium">
              {t('repository.actions.billableMinutes', { count: usage.data.billableMinutes })}
            </span>{' '}
            <span className="text-muted-foreground">
              ·{' '}
              {t('repository.actions.usageSummary', {
                jobMinutes: usage.data.jobMinutes,
                jobs: usage.data.jobs,
                runs: usage.data.runs,
              })}
              {usage.data.windowFrom
                ? ` ${t('repository.actions.since', { time: relativeTime(usage.data.windowFrom) })}`
                : ''}
            </span>
          </p>
          <div className="grid gap-0.5">
            {usage.data.byOs.map((row) => (
              <div key={row.os} className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant="outline" className="px-1.5 text-mini capitalize">
                  {row.os}
                </Badge>
                <span className="text-muted-foreground">
                  {t('repository.actions.osUsage', {
                    jobs: row.jobs,
                    jobMinutes: row.jobMinutes,
                    billable: row.billableMinutes,
                  })}
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {usage.data.private
              ? t('repository.actions.billableNotePrivate')
              : t('repository.actions.billableNotePublic')}
          </p>
          {usage.data.conclusions.length ? (
            <p className="text-xs text-muted-foreground">
              {t('repository.actions.conclusions', {
                list: usage.data.conclusions
                  .map((row) => `${row.conclusion} ${row.count}`)
                  .join(' · '),
              })}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

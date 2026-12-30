import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Tip } from '@dockflow/lib/components/Tip';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, GitPullRequest, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getGitHost } from '../git-host/get-git-host';
import type { GitApi } from '../git-host/git-host-types';

/**
 * Source Control GitHub section (.agents/notes/plans/context-bus.md §5): current
 * branch card with PR state/checks/review decision, create-PR dialog
 * (base picker, commit prefill, draft, labels/reviewers, push-first),
 * draft-with-agent through the context bus, and send-failing-checks.
 * Repo identity resolves from the origin remote; a non-GitHub remote
 * renders the explanation instead of actions.
 */
export function GitHubSection({
  branch,
  upstream,
  ahead,
}: {
  branch: string;
  upstream: string | null;
  ahead: number;
}) {
  const { t } = useTranslation();
  const host = getGitHost();
  const trpc = host.useGitApi();
  const client = trpc;
  const parseGithubRemote = host.parseGithubRemote;
  const sendItemsToComposer = host.sendItemsToComposer;
  const makeContextItem = host.makeContextItem;
  const openBrowserTab = host.openBrowserTab;
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);

  const remotes = useQuery(trpc.git.remotes.queryOptions());
  const origin = remotes.data?.remotes.find((remote) => remote.name === 'origin');
  const repoRef = useMemo(
    () => (origin ? parseGithubRemote(origin.url) : null),
    [origin, parseGithubRemote],
  );
  const enabled = Boolean(repoRef);
  const meta = useQuery({
    ...trpc.integrations.githubRepoMeta.queryOptions({
      owner: repoRef?.owner ?? '',
      repo: repoRef?.name ?? '',
    }),
    enabled,
    retry: false,
  });
  const branchPr = useQuery({
    ...trpc.integrations.githubBranchPullRequest.queryOptions({
      owner: repoRef?.owner ?? '',
      repo: repoRef?.name ?? '',
      branch,
    }),
    enabled,
    retry: false,
    // Poll for PR/check changes only while GitHub is connected; the
    // typed unavailable answer stops the interval instead of
    // re-asking every minute (connecting remounts/refetches).
    refetchInterval: (query) => (query.state.data?.unavailable ? false : 60_000),
  });
  const branches = useQuery({ ...trpc.git.branches.queryOptions(), enabled });

  // Palette/omnibar/toolbar "Create pull request" opens this dialog.
  useEffect(() => {
    const onCreatePr = () => setDialogOpen(true);
    window.addEventListener('dockflow:create-pr', onCreatePr);
    return () => window.removeEventListener('dockflow:create-pr', onCreatePr);
  }, []);

  if (remotes.isPending) return null;
  if (!repoRef) {
    return (
      <div className="px-1.5 pt-2">
        <p className="text-caption font-medium tracking-wide text-muted-foreground uppercase">
          {t('contextBus.github', { defaultValue: 'GitHub' })}
        </p>
        <p className="px-0.5 py-1 text-xs text-muted-foreground">
          {t('contextBus.noGithubRemote', {
            defaultValue: 'No GitHub origin remote — pull requests unavailable.',
          })}
        </p>
      </div>
    );
  }

  const pr = branchPr.data?.pullRequest;
  const unavailable = branchPr.data?.unavailable ?? meta.data?.unavailable ?? null;
  const sendFailingChecks = () => {
    if (!pr) return;
    const failing = pr.checkRuns.filter(
      (check) =>
        check.status === 'completed' &&
        !['success', 'neutral', 'skipped'].includes(check.conclusion ?? ''),
    );
    sendItemsToComposer(
      [
        makeContextItem({
          kind: 'pull-request',
          label: `PR #${pr.number} ${pr.title}`,
          source: { panelId: 'git', targetType: 'github-pull' },
          ref: { repo: repoRef, number: pr.number, url: pr.url },
          body: `Branch ${branch} → ${pr.baseRef}\nChecks: ${pr.checks.passing} passing, ${pr.checks.failing} failing, ${pr.checks.pending} pending\nReview: ${pr.reviewDecision}`,
        }),
        makeContextItem({
          kind: 'text',
          label: `Failing checks: ${failing.map((check) => check.name).join(', ')}`,
          source: { panelId: 'git', targetType: 'github-checks' },
          ref: { repo: repoRef, number: pr.number },
          body: failing
            .map((check) => `- ${check.name}: ${check.conclusion ?? check.status} (${check.url})`)
            .join('\n'),
        }),
      ],
      {
        message: t('contextBus.fixChecks', {
          defaultValue: 'Fix the failing checks on this pull request.',
        }),
      },
    );
  };

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 px-1.5 pt-2">
      <p className="text-caption font-medium tracking-wide text-muted-foreground uppercase">
        {t('contextBus.github', { defaultValue: 'GitHub' })} · {repoRef.owner}/{repoRef.name}
      </p>
      <div className="rounded-md bg-accent/50 px-2 py-1.5 text-xs">
        <div className="flex min-w-0 items-center gap-1.5">
          <GitPullRequest className="size-3.5 shrink-0" />
          <span className="min-w-0 truncate font-medium">{branch}</span>
          <span className="shrink-0 text-muted-foreground">
            {upstream ?? t('contextBus.noUpstream', { defaultValue: 'no upstream' })}
            {ahead > 0 ? ` · ↑${ahead}` : ''}
          </span>
        </div>
        {branchPr.isPending ? (
          <p className="pt-1 text-muted-foreground">
            {t('contextBus.checkingPr', { defaultValue: 'Checking pull request…' })}
          </p>
        ) : unavailable ? (
          <p className="pt-1 text-muted-foreground">{unavailable}</p>
        ) : branchPr.isError ? (
          <p className="pt-1 text-muted-foreground">{branchPr.error.message}</p>
        ) : pr ? (
          <div className="grid gap-1 pt-1">
            <Button
              variant="plain"
              size="none"
              type="button"
              className="min-w-0 truncate text-start font-medium hover:underline"
              onClick={() => openBrowserTab({ url: pr.url })}
            >
              #{pr.number} {pr.title}
              {pr.draft ? ' (draft)' : ''}
            </Button>
            <div className="flex flex-wrap items-center gap-1">
              <Badge variant="outline" className="px-1 text-mini">
                <Check className="size-3" /> {pr.checks.passing}
              </Badge>
              {pr.checks.failing > 0 ? (
                <Badge variant="destructive" className="px-1 text-mini">
                  <X className="size-3" /> {pr.checks.failing}
                </Badge>
              ) : null}
              {pr.checks.pending > 0 ? (
                <Badge variant="secondary" className="px-1 text-mini">
                  {pr.checks.pending} pending
                </Badge>
              ) : null}
              <Badge variant="outline" className="px-1 text-mini">
                {pr.reviewDecision}
              </Badge>
            </div>
            {pr.checks.failingNames.length > 0 ? (
              <>
                <p className="truncate text-muted-foreground">
                  {pr.checks.failingNames.join(', ')}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-6 text-xs"
                  onClick={sendFailingChecks}
                >
                  {t('contextBus.sendFailingChecks', {
                    defaultValue: 'Send failing checks to agent',
                  })}
                </Button>
              </>
            ) : null}
          </div>
        ) : (
          <Button
            size="sm"
            className="mt-1.5 h-6 w-full text-xs"
            disabled={branch === meta.data?.defaultBranch}
            onClick={() => setDialogOpen(true)}
          >
            <GitPullRequest className="size-3.5" />
            {t('contextBus.createPr', { defaultValue: 'Create pull request' })}
          </Button>
        )}
      </div>
      <CreatePullRequestDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        repoRef={repoRef}
        branch={branch}
        upstream={upstream}
        defaultBranch={meta.data?.defaultBranch ?? 'main'}
        branchNames={(branches.data?.branches ?? [])
          .filter((item) => !item.remote)
          .flatMap((item) => (item.name ? [item.name] : []))}
        labels={meta.data?.labels ?? []}
        collaborators={meta.data?.collaborators ?? []}
        onCreated={() => {
          fireAndForget(
            'refresh GitHub queries after creating a pull request',
            queryClient.invalidateQueries({
              predicate: (query) =>
                Array.isArray(query.queryKey[0]) && query.queryKey[0][0] === 'integrations',
            }),
          );
        }}
        client={client}
      />
    </div>
  );
}

type TrpcClient = GitApi;

function CreatePullRequestDialog({
  open,
  onOpenChange,
  repoRef,
  branch,
  upstream,
  defaultBranch,
  branchNames,
  labels,
  collaborators,
  onCreated,
  client,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  repoRef: { owner: string; name: string };
  branch: string;
  upstream: string | null;
  defaultBranch: string;
  branchNames: string[];
  labels: Array<{ name: string; color: string }>;
  collaborators: Array<{ login: string; avatarUrl: string }>;
  onCreated: () => void;
  client: TrpcClient;
}) {
  const { t } = useTranslation();
  const host = getGitHost();
  const trpc = host.useGitApi();
  const pullRequestPrefill = host.pullRequestPrefill;
  const sendItemsToComposer = host.sendItemsToComposer;
  const [base, setBase] = useState(defaultBranch);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [draft, setDraft] = useState(false);
  const [pushFirst, setPushFirst] = useState(true);
  const [pickedLabels, setPickedLabels] = useState<string[]>([]);
  const [pickedReviewers, setPickedReviewers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const branchCommits = useQuery({
    ...trpc.git.branchCommits.queryOptions({ base }),
    enabled: open,
  });

  // Prefill once per open from branch + commits (never clobber typing).
  useEffect(() => {
    if (!open) return;
    setBase(defaultBranch);
    setPushFirst(!upstream);
    setPickedLabels([]);
    setPickedReviewers([]);
    setDraft(false);
    setSubmitted(false);
  }, [open, defaultBranch, upstream]);
  useEffect(() => {
    if (!open || !branchCommits.data) return;
    const prefill = pullRequestPrefill(
      branch,
      branchCommits.data.commits.map((commit) => commit.message.split('\n')[0] ?? ''),
    );
    setTitle((current) => current || prefill.title);
    setBody((current) => current || prefill.body);
  }, [open, branch, branchCommits.data, pullRequestPrefill]);

  const create = useMutation(
    trpc.integrations.githubCreatePullRequest.mutationOptions({
      onSuccess: (data) => {
        toast.add({
          title: t('contextBus.prCreated', {
            defaultValue: `Pull request #${data.number} created`,
          }),
          description: data.url,
        });
        onOpenChange(false);
        onCreated();
      },
      onError: (error) =>
        toast.add({
          title: t('contextBus.prFailed', { defaultValue: 'Could not create pull request' }),
          description: error.message,
        }),
    }),
  );

  const validate = () =>
    collectFormErrors([
      {
        fieldId: 'pr-base',
        label: 'Base',
        message: branch === base ? t('formPrBaseSame') : null,
      },
      ...validateRequiredText(
        [
          {
            fieldId: 'pr-title',
            label: t('contextBus.prTitle', { defaultValue: 'Title' }),
            value: title,
          },
        ],
        t('formFieldRequired'),
      ),
    ]);
  const formErrors = submitted ? validate() : [];
  const errorFor = (fieldId: string) =>
    formErrors.find((error) => error.fieldId === fieldId)?.message;

  const submit = async () => {
    setSubmitted(true);
    const first = firstFormErrorFieldId(validate());
    if (first) {
      focusFormField(first);
      return;
    }
    setBusy(true);
    try {
      if (pushFirst) await client.git.pushBranch({ branch });
      create.mutate({
        owner: repoRef.owner,
        repo: repoRef.name,
        head: branch,
        base,
        title: title.trim(),
        body,
        draft,
        labels: pickedLabels,
        reviewers: pickedReviewers,
      });
    } catch (error) {
      toast.add({
        title: t('contextBus.pushFailed', { defaultValue: 'Push failed' }),
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const draftWithAgent = async () => {
    const captured = await client.context.capture({ kind: 'branch-diff', base });
    onOpenChange(false);
    sendItemsToComposer(captured.items, {
      message: t('contextBus.draftPrBody', {
        defaultValue: `Draft a pull request title and body for branch ${branch} against ${base} from this diff.`,
      }),
    });
  };

  const toggle = (list: string[], value: string, set: (next: string[]) => void) =>
    set(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {t('contextBus.createPr', { defaultValue: 'Create pull request' })}
          </DialogTitle>
          <DialogDescription>
            {branch} → {base} · {repoRef.owner}/{repoRef.name}
            {branchCommits.data
              ? ` · ${branchCommits.data.commits.length} commit(s), ${branchCommits.data.filesChanged} file(s)`
              : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[60vh] gap-2 overflow-y-auto pe-1">
          <FormErrorSummary errors={formErrors} />
          <div className="flex items-center gap-2 text-xs">
            <Label htmlFor="pr-base">Base</Label>
            <select
              id="pr-base"
              aria-label="Base branch"
              aria-invalid={errorFor('pr-base') ? true : undefined}
              aria-describedby={errorFor('pr-base') ? 'pr-base-error' : undefined}
              className="h-7 rounded-md border border-border bg-background px-1.5"
              value={base}
              onChange={(event) => setBase(event.target.value)}
            >
              {[
                defaultBranch,
                ...branchNames.filter((name) => name !== defaultBranch && name !== branch),
              ].map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1 text-muted-foreground">
              <input
                type="checkbox"
                checked={draft}
                onChange={(event) => setDraft(event.target.checked)}
              />
              Draft
            </label>
            <label className="flex items-center gap-1 text-muted-foreground">
              <input
                type="checkbox"
                checked={pushFirst}
                onChange={(event) => setPushFirst(event.target.checked)}
              />
              {t('contextBus.pushFirst', { defaultValue: 'Push branch first' })}
            </label>
          </div>
          {errorFor('pr-base') ? (
            <p id="pr-base-error" className="text-xs text-destructive">
              {errorFor('pr-base')}
            </p>
          ) : null}
          <div className="grid gap-1">
            <Label htmlFor="pr-title">
              {t('contextBus.prTitle', { defaultValue: 'Title' })}
              <RequiredMark />
            </Label>
            <Input
              id="pr-title"
              aria-required
              aria-invalid={errorFor('pr-title') ? true : undefined}
              aria-describedby={errorFor('pr-title') ? 'pr-title-error' : undefined}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={t('contextBus.prTitle', { defaultValue: 'Title' })}
            />
            {errorFor('pr-title') ? (
              <p id="pr-title-error" className="text-xs text-destructive">
                {errorFor('pr-title')}
              </p>
            ) : null}
          </div>
          <div className="grid gap-1">
            <Label htmlFor="pr-body">
              {t('contextBus.prBodyLabel', { defaultValue: 'Description' })}
            </Label>
            <Textarea
              id="pr-body"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder={t('contextBus.prBody', { defaultValue: 'Description…' })}
              rows={6}
            />
          </div>
          {labels.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-xs text-muted-foreground">Labels</span>
              {labels.slice(0, 24).map((label) => (
                <Button
                  variant="ghost"
                  size="default"
                  key={label.name}
                  type="button"
                  aria-pressed={pickedLabels.includes(label.name)}
                  onClick={() => toggle(pickedLabels, label.name, setPickedLabels)}
                >
                  <Badge
                    variant={pickedLabels.includes(label.name) ? 'default' : 'outline'}
                    className="px-1.5 text-mini"
                  >
                    {label.name}
                  </Badge>
                </Button>
              ))}
            </div>
          ) : null}
          {collaborators.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-xs text-muted-foreground">Reviewers</span>
              {collaborators.slice(0, 24).map((user) => (
                <Button
                  variant="ghost"
                  size="default"
                  key={user.login}
                  type="button"
                  aria-pressed={pickedReviewers.includes(user.login)}
                  onClick={() => toggle(pickedReviewers, user.login, setPickedReviewers)}
                >
                  <Badge
                    variant={pickedReviewers.includes(user.login) ? 'default' : 'outline'}
                    className="px-1.5 text-mini"
                  >
                    {user.login}
                  </Badge>
                </Button>
              ))}
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Tip
            content={t('contextBus.draftWithAgentTip', {
              defaultValue: 'Send the branch diff to an agent to draft title + body',
            })}
          >
            <Button variant="outline" className="me-auto" onClick={() => void draftWithAgent()}>
              {t('contextBus.draftWithAgent', { defaultValue: 'Draft with agent' })}
            </Button>
          </Tip>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('browser.cancel', { defaultValue: 'Cancel' })}
          </Button>
          <Button disabled={busy || create.isPending} onClick={() => void submit()}>
            {t('contextBus.createPr', { defaultValue: 'Create pull request' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

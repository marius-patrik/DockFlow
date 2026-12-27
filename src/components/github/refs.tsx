import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  GitBranch,
  GitCommitHorizontal,
  GitCompareArrows,
  Plus,
  ShieldCheck,
  Tag,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
  type CommitOpTarget,
  cherryPickGuidance,
  commitSubject,
  revertGuidance,
} from '@/lib/github-commit-ops';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import { prFileStatusLabel } from './pr-files';
import { MarkdownBody, relativeTime, selectClassName, splitRepo, UserChip } from './shared';

/** Branches / tags / commits surfaces (parity slice 5, §4). */

function useInvalidate() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries(trpc.integrations.pathFilter());
}

type Translate = ReturnType<typeof useTranslation>['t'];

function requestFailed(t: Translate) {
  return (error: unknown) =>
    toast.add({
      title: t('repository.refs.requestFailed'),
      description: error instanceof Error ? error.message : String(error),
    });
}

/** Localise a GitHub compare-status value; unknown values pass through raw. */
function compareStatusLabel(t: Translate, value: string) {
  const known: Record<string, string> = {
    identical: 'Identical',
    ahead: 'Ahead',
    behind: 'Behind',
    diverged: 'Diverged',
  };
  const key = known[value];
  return key ? t(`repository.refs.compare${key}`) : value;
}

export function BranchesTab({
  fullName,
  defaultBranch,
  onOpenFiles,
}: {
  fullName: string;
  defaultBranch: string;
  onOpenFiles: (branch: string) => void;
}) {
  const { t } = useTranslation();
  const onError = requestFailed(t);
  const trpc = useTRPC();
  const invalidate = useInvalidate();
  const base = splitRepo(fullName);
  const branches = useQuery(trpc.integrations.githubBranches.queryOptions(base));
  const [newBranch, setNewBranch] = useState('');
  const [fromRef, setFromRef] = useState('');
  const [compareBase, setCompareBase] = useState('');
  const [compareHead, setCompareHead] = useState('');
  const [protectionBranch, setProtectionBranch] = useState<string | null>(null);

  const create = useMutation(
    trpc.integrations.githubCreateBranch.mutationOptions({
      onSuccess: () => {
        setNewBranch('');
        invalidate();
        toast.add({ title: t('repository.refs.branchCreated') });
      },
      onError,
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteBranch.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const rename = useMutation(
    trpc.integrations.githubRenameBranch.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const compare = useQuery({
    ...trpc.integrations.githubCompare.queryOptions({
      ...base,
      base: compareBase || defaultBranch,
      head: compareHead,
    }),
    enabled: Boolean(compareHead),
  });

  if (branches.isPending) return <Skeleton className="m-3 h-24" />;
  if (branches.isError)
    return <PanelError title={t('repository.refs.couldNotLoadBranches')} error={branches.error} />;
  const names = branches.data.map((branch) => branch.name);

  return (
    <ScrollArea className="h-full min-w-0">
      <div className="grid gap-3 p-3">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (newBranch.trim())
              create.mutate({
                ...base,
                branch: newBranch.trim(),
                fromRef: fromRef || undefined,
              });
          }}
        >
          <Input
            value={newBranch}
            onChange={(event) => setNewBranch(event.target.value)}
            placeholder={t('repository.refs.newBranchName')}
            className="h-8 w-52"
            aria-label={t('repository.refs.newBranchName')}
          />
          <select
            aria-label={t('repository.refs.createFrom')}
            className={selectClassName}
            value={fromRef}
            onChange={(event) => setFromRef(event.target.value)}
          >
            <option value="">{t('repository.refs.fromRef', { ref: defaultBranch })}</option>
            {names.map((name) => (
              <option key={name} value={name}>
                {t('repository.refs.fromRef', { ref: name })}
              </option>
            ))}
          </select>
          <Button size="sm" type="submit" disabled={create.isPending}>
            <Plus className="size-3.5" /> {t('repository.refs.createBranch')}
          </Button>
        </form>

        <div className="grid gap-0.5">
          {branches.data.map((branch) => (
            <div
              key={branch.name}
              className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
            >
              <GitBranch className="size-4 shrink-0 text-muted-foreground" />
              <button
                type="button"
                className="min-w-0 truncate font-medium hover:underline"
                onClick={() => onOpenFiles(branch.name)}
              >
                {branch.name}
              </button>
              {branch.name === defaultBranch ? (
                <Badge variant="secondary">{t('repository.refs.defaultBadge')}</Badge>
              ) : null}
              {branch.protected ? (
                <Badge variant="outline">{t('repository.refs.protectedBadge')}</Badge>
              ) : null}
              <span className="font-mono text-[11px] text-muted-foreground">
                {branch.sha.slice(0, 7)}
              </span>
              <span className="ml-auto flex shrink-0 gap-1">
                <Button size="sm" variant="ghost" onClick={() => setProtectionBranch(branch.name)}>
                  <ShieldCheck className="size-3.5" /> {t('repository.refs.protection')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const next = window.prompt(t('repository.refs.renamePrompt'), branch.name);
                    if (next && next !== branch.name)
                      rename.mutate({ ...base, branch: branch.name, newName: next });
                  }}
                >
                  {t('repository.refs.rename')}
                </Button>
                {branch.name !== defaultBranch ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('repository.refs.deleteBranchAria', { branch: branch.name })}
                    onClick={() => {
                      if (
                        window.confirm(
                          t('repository.refs.deleteBranchConfirm', { branch: branch.name }),
                        )
                      )
                        remove.mutate({ ...base, branch: branch.name });
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                ) : null}
              </span>
            </div>
          ))}
        </div>

        <div className="grid gap-2 rounded-md border p-3">
          <h3 className="flex items-center gap-2 text-sm font-medium">
            <GitCompareArrows className="size-4" /> {t('repository.refs.compare')}
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select
              aria-label={t('repository.refs.compareBase')}
              className={selectClassName}
              value={compareBase || defaultBranch}
              onChange={(event) => setCompareBase(event.target.value)}
            >
              {names.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <span className="text-muted-foreground">…</span>
            <select
              aria-label={t('repository.refs.compareHead')}
              className={selectClassName}
              value={compareHead}
              onChange={(event) => setCompareHead(event.target.value)}
            >
              <option value="">{t('repository.refs.selectHead')}</option>
              {names.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          {compareHead ? (
            compare.isPending ? (
              <Skeleton className="h-16" />
            ) : compare.isError ? (
              <PanelError title={t('repository.refs.couldNotCompare')} error={compare.error} />
            ) : (
              <div className="grid gap-1 text-sm">
                <p className="text-muted-foreground">
                  {t('repository.refs.compareSummary', {
                    status: compareStatusLabel(t, compare.data.status),
                    ahead: compare.data.aheadBy,
                    behind: compare.data.behindBy,
                    commits: compare.data.totalCommits,
                    files: compare.data.files.length,
                  })}
                </p>
                {compare.data.commits.map((commit) => (
                  <p key={commit.sha} className="truncate">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {commit.sha.slice(0, 7)}
                    </span>{' '}
                    {commit.message.split('\n')[0]}
                  </p>
                ))}
                {compare.data.files.map((file) => (
                  <p key={file.filename} className="truncate text-xs text-muted-foreground">
                    {prFileStatusLabel(t, file.status)} {file.filename} (+{file.additions} −
                    {file.deletions})
                  </p>
                ))}
              </div>
            )
          ) : null}
        </div>
      </div>
      {protectionBranch ? (
        <ProtectionDialog
          fullName={fullName}
          branch={protectionBranch}
          onClose={() => setProtectionBranch(null)}
        />
      ) : null}
    </ScrollArea>
  );
}

function ProtectionDialog({
  fullName,
  branch,
  onClose,
}: {
  fullName: string;
  branch: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const onError = requestFailed(t);
  const trpc = useTRPC();
  const invalidate = useInvalidate();
  const base = splitRepo(fullName);
  const protection = useQuery(
    trpc.integrations.githubBranchProtection.queryOptions({ ...base, branch }),
  );
  const [reviews, setReviews] = useState(1);
  const [admins, setAdmins] = useState(false);
  const [force, setForce] = useState(false);
  const [deletions, setDeletions] = useState(false);
  const update = useMutation(
    trpc.integrations.githubUpdateBranchProtection.mutationOptions({
      onSuccess: () => {
        invalidate();
        onClose();
        toast.add({ title: t('repository.refs.protectionUpdated') });
      },
      onError,
    }),
  );
  const data = protection.data;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('repository.refs.protectionTitle', { branch })}</DialogTitle>
        </DialogHeader>
        {protection.isPending ? (
          <Skeleton className="h-24" />
        ) : protection.isError ? (
          <PanelError
            title={t('repository.refs.couldNotLoadProtection')}
            error={protection.error}
          />
        ) : data?.protected ? (
          <dl className="grid gap-1 text-sm">
            <p>
              {t('repository.refs.requiredReviews', {
                count: data.requiredReviews?.count ?? t('repository.refs.none'),
              })}
            </p>
            <p>
              {t('repository.refs.statusChecks', {
                value: data.requiredStatusChecks
                  ? data.requiredStatusChecks.contexts.join(', ') || t('repository.refs.required')
                  : t('repository.refs.none'),
              })}
            </p>
            <p>
              {t('repository.refs.enforceAdmins', {
                value: t(data.enforceAdmins ? 'repository.refs.yes' : 'repository.refs.no'),
              })}
            </p>
            <p>
              {t('repository.refs.linearHistory', {
                value: t(data.requiredLinearHistory ? 'repository.refs.yes' : 'repository.refs.no'),
              })}
            </p>
            <p>
              {t('repository.refs.forcePushes', {
                value: t(
                  data.allowForcePushes ? 'repository.refs.allowed' : 'repository.refs.blocked',
                ),
              })}
            </p>
            <p>
              {t('repository.refs.deletions', {
                value: t(
                  data.allowDeletions ? 'repository.refs.allowed' : 'repository.refs.blocked',
                ),
              })}
            </p>
            <p>
              {t('repository.refs.conversationResolution', {
                value: t(
                  data.requiredConversationResolution
                    ? 'repository.refs.required'
                    : 'repository.refs.no',
                ),
              })}
            </p>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">{t('repository.refs.noProtection')}</p>
        )}
        <div className="grid gap-2 text-sm">
          <label htmlFor="branch-protection-reviews" className="flex items-center gap-2">
            {t('repository.refs.requiredApprovingReviews')}
            <Input
              id="branch-protection-reviews"
              type="number"
          <label className="flex items-center gap-2" htmlFor="branch-required-reviews">
            Required approving reviews
            <NumericInput
              id="branch-required-reviews"
              min={0}
              max={6}
              step={1}
              value={reviews}
              onChange={setReviews}
              className="h-8 w-20"
            />
          </label>
          {(
            [
              [t('repository.refs.enforceAdminsLabel'), admins, setAdmins],
              [t('repository.refs.allowForcePushes'), force, setForce],
              [t('repository.refs.allowDeletions'), deletions, setDeletions],
            ] as const
          ).map(([label, value, setter]) => (
            <label key={label} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={value}
                onChange={(event) => setter(event.target.checked)}
              />
              {label}
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.refs.cancel')}
          </Button>
          <Button
            disabled={update.isPending}
            onClick={() =>
              update.mutate({
                ...base,
                branch,
                requiredReviewCount: Math.round(reviews),
                enforceAdmins: admins,
                allowForcePushes: force,
                allowDeletions: deletions,
              })
            }
          >
            {t('repository.refs.saveProtection')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CommitsTab({
  fullName,
  refName,
  defaultBranch,
  navigate,
}: {
  fullName: string;
  refName?: string | undefined;
  defaultBranch: string;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const base = splitRepo(fullName);
  const commits = useQuery(trpc.integrations.githubCommits.queryOptions({ ...base, ref: refName }));
  const [selected, setSelected] = useState<string | null>(null);
  if (commits.isPending) return <Skeleton className="m-3 h-24" />;
  if (commits.isError)
    return <PanelError title={t('repository.refs.couldNotLoadCommits')} error={commits.error} />;
  return (
    <ScrollArea className="h-full min-w-0">
      <div className="grid gap-0.5 p-2">
        {commits.data.items.map((commit) => (
          <button
            key={commit.sha}
            type="button"
            className="flex min-w-0 items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent"
            onClick={() => setSelected(commit.sha)}
          >
            <GitCommitHorizontal className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{commit.message.split('\n')[0]}</span>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <UserChip user={commit.author} />
                <span>{relativeTime(commit.date)}</span>
                {commit.verified ? (
                  <Badge variant="outline">
                    <BadgeCheck className="size-3" /> {t('repository.refs.verified')}
                  </Badge>
                ) : null}
              </span>
            </span>
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
              {commit.sha.slice(0, 7)}
            </span>
          </button>
        ))}
      </div>
      {selected ? (
        <CommitDialog
          fullName={fullName}
          sha={selected}
          defaultBranch={defaultBranch}
          navigate={navigate}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </ScrollArea>
  );
}

function CommitDialog({
  fullName,
  sha,
  defaultBranch,
  navigate,
  onClose,
}: {
  fullName: string;
  sha: string;
  defaultBranch: string;
  navigate: (route: GitHubRoute) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const onError = requestFailed(t);
  const trpc = useTRPC();
  const invalidate = useInvalidate();
  const base = splitRepo(fullName);
  const commit = useQuery(trpc.integrations.githubCommit.queryOptions({ ...base, sha }));
  const comments = useQuery(trpc.integrations.githubCommitComments.queryOptions({ ...base, sha }));
  const [body, setBody] = useState('');
  const comment = useMutation(
    trpc.integrations.githubCreateCommitComment.mutationOptions({
      onSuccess: () => {
        setBody('');
        invalidate();
      },
      onError,
    }),
  );
  const react = useMutation(
    trpc.integrations.githubReactCommitComment.mutationOptions({
      onSuccess: invalidate,
      onError,
    }),
  );
  const data = commit.data;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm">{sha.slice(0, 12)}</DialogTitle>
        </DialogHeader>
        {commit.isPending ? (
          <Skeleton className="h-32" />
        ) : commit.isError ? (
          <PanelError title={t('repository.refs.couldNotLoadCommit')} error={commit.error} />
        ) : data ? (
          <div className="grid gap-3 text-sm">
            <MarkdownBody text={data.message} />
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <UserChip user={data.author} />
              <span>{relativeTime(data.date)}</span>
              {data.verified ? (
                <Badge variant="outline">
                  <BadgeCheck className="size-3" /> {t('repository.refs.verified')}
                  {data.verificationReason ? ` (${data.verificationReason})` : ''}
                </Badge>
              ) : (
                <Badge variant="secondary">{t('repository.refs.unverified')}</Badge>
              )}
              <span>
                {t('repository.refs.parents', {
                  value:
                    data.parents.map((parent) => parent.slice(0, 7)).join(', ') ||
                    t('repository.refs.none'),
                })}
              </span>
              {data.stats ? (
                <span>
                  +{data.stats.additions} −{data.stats.deletions}
                </span>
              ) : null}
            </p>
            <CommitOpsSection
              fullName={fullName}
              sha={data.sha}
              subject={commitSubject(data.message)}
              parentCount={data.parents.length}
              defaultBranch={defaultBranch}
              navigate={navigate}
              onClose={onClose}
            />
            {data.checks.length ? (
              <div className="grid gap-1">
                <h3 className="font-medium">{t('repository.refs.checks')}</h3>
                {data.checks.map((check) => (
                  <p key={check.id} className="text-xs text-muted-foreground">
                    {check.name}: {check.conclusion ?? check.status}
                  </p>
                ))}
              </div>
            ) : null}
            <div className="grid gap-2">
              <h3 className="font-medium">
                {t('repository.refs.changedFiles', { count: data.files.length })}
              </h3>
              {data.files.map((file) => (
                <details key={file.filename} className="rounded-md border p-2">
                  <summary className="cursor-pointer truncate text-xs">
                    {prFileStatusLabel(t, file.status)} {file.filename} (+{file.additions} −
                    {file.deletions})
                  </summary>
                  {file.patch ? (
                    <pre className="mt-2 overflow-x-auto text-[11px]">{file.patch}</pre>
                  ) : null}
                </details>
              ))}
            </div>
            <div className="grid gap-2">
              <h3 className="font-medium">{t('repository.refs.comments')}</h3>
              {(comments.data ?? []).map((entry) => (
                <div key={entry.id} className="rounded-md border p-2">
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <UserChip user={entry.user} /> {relativeTime(entry.createdAt)}
                    {entry.path ? (
                      <span>
                        {entry.path}
                        {entry.line ? `:${entry.line}` : ''}
                      </span>
                    ) : null}
                  </p>
                  <MarkdownBody text={entry.body} />
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => react.mutate({ ...base, commentId: entry.id, reaction: '+1' })}
                  >
                    👍 {entry.reactions?.plusOne ?? 0}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      react.mutate({ ...base, commentId: entry.id, reaction: 'heart' })
                    }
                  >
                    ❤️ {entry.reactions?.heart ?? 0}
                  </Button>
                </div>
              ))}
              <Textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder={t('repository.refs.commentPlaceholder')}
                aria-label={t('repository.refs.commentAria')}
              />
              <Button
                size="sm"
                className="w-fit"
                disabled={!body.trim() || comment.isPending}
                onClick={() => comment.mutate({ ...base, sha, body })}
              >
                {t('repository.refs.comment')}
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Revert / cherry-pick (slice 24): the server clones, runs real
 * git, pushes a branch and opens a PR; conflicts report plainly
 * with the manual guidance below as the fallback path.
 */
function CommitOpsSection({
  fullName,
  sha,
  subject,
  parentCount,
  defaultBranch,
  navigate,
  onClose,
}: {
  fullName: string;
  sha: string;
  subject: string;
  parentCount: number;
  defaultBranch: string;
  navigate: (route: GitHubRoute) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const onError = requestFailed(t);
  const trpc = useTRPC();
  const invalidate = useInvalidate();
  const base = splitRepo(fullName);
  const branches = useQuery(trpc.integrations.githubBranches.queryOptions(base));
  const [targetBranch, setTargetBranch] = useState(defaultBranch);
  const [result, setResult] = useState<{ pullNumber: number; branch: string } | null>(null);
  const onDone = (data: { pullNumber: number; branch: string }) => {
    setResult(data);
    invalidate();
    toast.add({ title: t('repository.refs.prCreated', { number: data.pullNumber }) });
  };
  const revert = useMutation(
    trpc.integrations.githubRevertCommit.mutationOptions({ onSuccess: onDone, onError }),
  );
  const cherryPick = useMutation(
    trpc.integrations.githubCherryPickCommit.mutationOptions({ onSuccess: onDone, onError }),
  );
  const busy = revert.isPending || cherryPick.isPending;
  const target: CommitOpTarget = {
    owner: base.owner,
    repo: base.repo,
    sha,
    subject,
    baseBranch: targetBranch,
    parentCount,
  };
  return (
    <div className="grid gap-2 rounded-md border p-2">
      <h3 className="font-medium">{t('repository.refs.revertCherryPick')}</h3>
      <p className="text-xs text-muted-foreground">
        {t(
          parentCount > 1
            ? 'repository.refs.revertDescriptionMerge'
            : 'repository.refs.revertDescription',
        )}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={t('repository.refs.targetBranch')}
          className={selectClassName}
          value={targetBranch}
          onChange={(event) => setTargetBranch(event.target.value)}
        >
          {(branches.data ?? []).map((branch) => (
            <option key={branch.name} value={branch.name}>
              {branch.name}
            </option>
          ))}
          {branches.data?.some((branch) => branch.name === targetBranch) ? null : (
            <option value={targetBranch}>{targetBranch}</option>
          )}
        </select>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => revert.mutate({ ...base, sha, baseBranch: targetBranch })}
        >
          {revert.isPending ? t('repository.refs.reverting') : t('repository.refs.revertCreatesPr')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => cherryPick.mutate({ ...base, sha, targetBranch })}
        >
          {cherryPick.isPending
            ? t('repository.refs.cherryPicking')
            : t('repository.refs.cherryPickCreatesPr')}
        </Button>
      </div>
      {result ? (
        <p className="flex items-center gap-2 text-xs">
          <span>
            {t('repository.refs.branchToPr', {
              branch: result.branch,
              number: result.pullNumber,
            })}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              onClose();
              navigate({ kind: 'pull', repo: fullName, number: result.pullNumber });
            }}
          >
            {t('repository.refs.openPullRequest')}
          </Button>
        </p>
      ) : null}
      <details className="text-xs">
        <summary className="cursor-pointer text-muted-foreground">
          {t('repository.refs.localGuidance')}
        </summary>
        <pre className="mt-1 overflow-x-auto rounded bg-muted p-2 text-[11px]">
          {cherryPickGuidance(target).join('\n')}
        </pre>
        <pre className="mt-1 overflow-x-auto rounded bg-muted p-2 text-[11px]">
          {revertGuidance(target).join('\n')}
        </pre>
      </details>
    </div>
  );
}

export function TagsTab({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const onError = requestFailed(t);
  const trpc = useTRPC();
  const invalidate = useInvalidate();
  const base = splitRepo(fullName);
  const tags = useQuery(trpc.integrations.githubTags.queryOptions(base));
  const branches = useQuery(trpc.integrations.githubBranches.queryOptions(base));
  const [name, setName] = useState('');
  const [sha, setSha] = useState('');
  const [message, setMessage] = useState('');
  const create = useMutation(
    trpc.integrations.githubCreateTag.mutationOptions({
      onSuccess: () => {
        setName('');
        setMessage('');
        invalidate();
        toast.add({ title: t('repository.refs.tagCreated') });
      },
      onError,
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteTag.mutationOptions({ onSuccess: invalidate, onError }),
  );
  if (tags.isPending) return <Skeleton className="m-3 h-24" />;
  if (tags.isError)
    return <PanelError title={t('repository.refs.couldNotLoadTags')} error={tags.error} />;
  return (
    <ScrollArea className="h-full min-w-0">
      <div className="grid gap-3 p-3">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const target = sha || branches.data?.[0]?.sha;
            if (name.trim() && target)
              create.mutate({
                ...base,
                tag: name.trim(),
                sha: target,
                message: message.trim() || undefined,
              });
          }}
        >
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('repository.refs.tagName')}
            className="h-8 w-44"
            aria-label={t('repository.refs.tagNameAria')}
          />
          <select
            aria-label={t('repository.refs.tagTargetBranch')}
            className={selectClassName}
            value={sha}
            onChange={(event) => setSha(event.target.value)}
          >
            <option value="">{t('repository.refs.branchHead')}</option>
            {(branches.data ?? []).map((branch) => (
              <option key={branch.name} value={branch.sha}>
                {branch.name}
              </option>
            ))}
          </select>
          <Input
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={t('repository.refs.annotationOptional')}
            className="h-8 w-52"
            aria-label={t('repository.refs.tagAnnotation')}
          />
          <Button size="sm" type="submit" disabled={create.isPending}>
            <Plus className="size-3.5" /> {t('repository.refs.createTag')}
          </Button>
        </form>
        <div className="grid gap-0.5">
          {tags.data.items.map((tag) => (
            <div
              key={tag.name}
              className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
            >
              <Tag className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 truncate font-medium">{tag.name}</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {tag.sha.slice(0, 7)}
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto"
                aria-label={t('repository.refs.deleteTagAria', { tag: tag.name })}
                onClick={() => {
                  if (window.confirm(t('repository.refs.deleteTagConfirm', { tag: tag.name })))
                    remove.mutate({ ...base, tag: tag.name });
                }}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))}
          {tags.data.items.length === 0 ? (
            <p className="px-2 text-sm text-muted-foreground">{t('repository.refs.noTags')}</p>
          ) : null}
        </div>
      </div>
    </ScrollArea>
  );
}

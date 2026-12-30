<<<<<<<< HEAD:plugins/forge/components/github/refs/branches-tab.tsx
import { useMutation, useQuery } from '@tanstack/react-query';
import { GitBranch, GitCompareArrows, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelError } from '@/components/panel-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { promptText } from '@/lib/prompt/prompt-text';
import { useTRPC } from '@/lib/trpc';
import { prFileStatusLabel } from '../pr-file-status-label';
import { selectClassName } from '../shared';
import { splitRepo } from '../split-repo';
import { compareStatusLabel } from './compare-status-label';
import { ProtectionDialog } from './protection-dialog';
import { requestFailed } from './request-failed';
import { useInvalidate } from './use-invalidate';
========
/** Part 1 of 2 — split from ../refs.tsx; entry re-exports all parts. */

import { NumericInput } from '@dockflow/lib/components/NumericInput';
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
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import { promptText } from '@dockflow/lib/prompt/prompt-text';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  GitBranch,
  GitCommitHorizontal,
  GitCompareArrows,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitHubRoute } from '../../../functions/github-route';
import { getForgeHost } from '../../forge-host/get-forge-host';
import { prFileStatusLabel } from '../pr-files';
import { relativeTime, selectClassName, splitRepo, UserChip } from '../shared';
import { CommitDialog } from './part-02';

export function useInvalidate() {
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries(trpc.integrations.pathFilter());
}

export type Translate = ReturnType<typeof useTranslation>['t'];

export function requestFailed(t: Translate) {
  return (error: unknown) =>
    toast.add({
      title: t('repository.refs.requestFailed'),
      description: error instanceof Error ? error.message : String(error),
    });
}

/** Localise a GitHub compare-status value; unknown values pass through raw. */
export function compareStatusLabel(t: Translate, value: string) {
  const known: Record<string, string> = {
    identical: 'Identical',
    ahead: 'Ahead',
    behind: 'Behind',
    diverged: 'Diverged',
  };
  const key = known[value];
  return key ? t(`repository.refs.compare${key}`) : value;
}
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/refs/part-01.tsx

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
  const trpc = getForgeHost().useForgeApi();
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
              <Button
                variant="plain"
                size="none"
                type="button"
                className="min-w-0 truncate font-medium hover:underline"
                onClick={() => onOpenFiles(branch.name)}
              >
                {branch.name}
              </Button>
              {branch.name === defaultBranch ? (
                <Badge variant="secondary">{t('repository.refs.defaultBadge')}</Badge>
              ) : null}
              {branch.protected ? (
                <Badge variant="outline">{t('repository.refs.protectedBadge')}</Badge>
              ) : null}
              <span className="font-mono text-caption text-muted-foreground">
                {branch.sha.slice(0, 7)}
              </span>
              <span className="ms-auto flex shrink-0 gap-1">
                <Button size="sm" variant="ghost" onClick={() => setProtectionBranch(branch.name)}>
                  <ShieldCheck className="size-3.5" /> {t('repository.refs.protection')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    const next = await promptText({
                      title: t('repository.refs.renamePrompt'),
                      initialValue: branch.name,
                    });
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
                    onClick={async () => {
                      if (
                        await requestConfirm({
                          title: t('repository.refs.deleteBranchConfirm', { branch: branch.name }),
                          actionLabel: t('repository.refs.deleteBranchAria', {
                            branch: branch.name,
                          }),
                          destructive: true,
                        })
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
                    <span className="font-mono text-caption text-muted-foreground">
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
<<<<<<<< HEAD:plugins/forge/components/github/refs/branches-tab.tsx
========

export function ProtectionDialog({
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
  const trpc = getForgeHost().useForgeApi();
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
              {data.requiredReviews
                ? t('repository.refs.requiredReviews', { count: data.requiredReviews.count })
                : t('repository.refs.requiredReviewsNone')}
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
          <label className="flex items-center gap-2" htmlFor="branch-required-reviews">
            {t('repository.refs.requiredApprovingReviews')}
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
  const trpc = getForgeHost().useForgeApi();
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
          <Button
            variant="ghost"
            size="default"
            key={commit.sha}
            type="button"
            className="flex min-w-0 items-start gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-accent"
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
            <span className="shrink-0 font-mono text-caption text-muted-foreground">
              {commit.sha.slice(0, 7)}
            </span>
          </Button>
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
>>>>>>>> origin/agent/strangler-database:plugins/forge/components/github/refs/part-01.tsx

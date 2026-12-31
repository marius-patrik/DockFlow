import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import type { CommitOpTarget } from '@dockflow/lib/github-commit-ops';
import { cherryPickGuidance, revertGuidance } from '@dockflow/lib/github-commit-ops';
import type { GitHubRoute } from '@dockflow/lib/github-route';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { selectClassName } from '../shared';
import { splitRepo } from '../split-repo';
import { requestFailed } from './request-failed';
import { useInvalidate } from './use-invalidate';

/**
 * Revert / cherry-pick (slice 24): the server clones, runs real
 * git, pushes a branch and opens a PR; conflicts report plainly
 * with the manual guidance below as the fallback path.
 */
export function CommitOpsSection({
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
        <ChoiceSelect
          aria-label={t('repository.refs.targetBranch')}
          className={selectClassName}
          value={targetBranch}
          onValueChange={(event) => setTargetBranch(event)}
        >
          {(branches.data ?? []).map((branch) => (
            <option key={branch.name} value={branch.name}>
              {branch.name}
            </option>
          ))}
          {branches.data?.some((branch) => branch.name === targetBranch) ? null : (
            <option value={targetBranch}>{targetBranch}</option>
          )}
        </ChoiceSelect>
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
        <pre className="mt-1 overflow-x-auto rounded bg-muted p-2 text-caption">
          {cherryPickGuidance(target).join('\n')}
        </pre>
        <pre className="mt-1 overflow-x-auto rounded bg-muted p-2 text-caption">
          {revertGuidance(target).join('\n')}
        </pre>
      </details>
    </div>
  );
}

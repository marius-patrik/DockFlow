import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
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
import { toast } from '@dockflow/lib/components/ui/toast';
import { useContextActions } from '@dockflow/lib/context-target';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { issueBranchName } from '@dockflow/plugin-forge/functions/issue-branch-name';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { githubCreatePrefill } from '../../functions/github-create-prefill';

import { getForgeHost } from '../forge-host/get-forge-host';

/**
 * Branch-from-issue (.agents/plans/context-bus.md §5): issue rows gain a
 * "Create branch" context action; the dialog prefills
 * `issue-<n>-<slug>`, branches from the default branch + checks out,
 * and can send the issue to an agent through the context bus.
 */
export function BranchFromIssueHost({ defaultBranch }: { defaultBranch: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<{ repo: string; number: number; title: string } | null>(
    null,
  );
  const [name, setName] = useState('');
  const [sendToAgent, setSendToAgent] = useState(true);
  const [submitted, setSubmitted] = useState(false);

  useContextActions(['github-issue', 'github-pull'], (contextTarget) => {
    const repo = contextTarget.payload.repo;
    const number = Number(contextTarget.payload.number);
    if (!repo || !number) return null;
    const title = (contextTarget.payload.label ?? '').replace(/^#\d+\s*/, '');
    const followUp = {
      id: 'github.create-follow-up-issue',
      label: t('repository.filterBar.createFollowUpIssue'),
      group: 'primary' as const,
      onSelect: () => {
        const prefill = githubCreatePrefill({
          sourceKind: contextTarget.type === 'github-pull' ? 'pull' : 'issue',
          repo,
          number,
          title,
          followUpTitle: (sourceTitle) =>
            t('repository.filterBar.followUpTitle', { title: sourceTitle }),
          referenceBody: (reference, url) =>
            t('repository.filterBar.followUpBody', { reference, url }),
        });
        window.dispatchEvent(
          new CustomEvent('dockflow:github-create', { detail: { repo, ...prefill } }),
        );
      },
    };
    if (contextTarget.type === 'github-pull') return [followUp];
    return [
      {
        id: 'github.branch-from-issue',
        label: t('contextBus.createBranch', { defaultValue: 'Create branch…' }),
        group: 'primary',
        onSelect: () => setTarget({ repo, number, title }),
      },
      followUp,
    ];
  });

  useEffect(() => {
    if (target) {
      setName(issueBranchName(target.number, target.title));
      setSubmitted(false);
    }
  }, [target]);

  const formErrors = submitted
    ? validateRequiredText(
        [{ fieldId: 'issue-branch-name', label: 'Branch name', value: name }],
        t('formFieldRequired'),
      )
    : [];
  const nameError = formErrors[0]?.message;

  const createBranch = useMutation(
    trpc.git.createBranch.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          predicate: (query) => Array.isArray(query.queryKey[0]) && query.queryKey[0][0] === 'git',
        });
        toast.add({
          title: t('contextBus.branchCreated', { defaultValue: `Branch ${name} checked out` }),
        });
        if (target && sendToAgent) {
          const [owner, repoName] = target.repo.split('/');
          getForgeHost().sendItemsToComposer(
            [
              getForgeHost().makeContextItem({
                kind: 'issue',
                label: `#${target.number} ${target.title}`,
                source: { panelId: 'github', targetType: 'github-issue' },
                ref: {
                  repo: { owner: owner ?? '', name: repoName ?? '' },
                  number: target.number,
                  url: `https://github.com/${target.repo}/issues/${target.number}`,
                },
                body: `Issue #${target.number}: ${target.title}\nBranch: ${name} (from ${defaultBranch})`,
              }),
            ],
            {
              message: t('contextBus.workOnIssue', {
                defaultValue: `Work on this issue on branch ${name}.`,
              }),
            },
          );
        } else {
          getForgeHost().openPanel('git');
        }
        setTarget(null);
      },
      onError: (error) =>
        toast.add({
          title: t('contextBus.branchFailed', { defaultValue: 'Could not create branch' }),
          description: error.message,
        }),
    }),
  );

  const submit = () => {
    setSubmitted(true);
    const errors = validateRequiredText(
      [{ fieldId: 'issue-branch-name', label: 'Branch name', value: name }],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    createBranch.mutate({ name: name.trim(), from: defaultBranch });
  };

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && setTarget(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t('contextBus.createBranch', { defaultValue: 'Create branch…' })}
          </DialogTitle>
          <DialogDescription>
            {target ? `#${target.number} ${target.title} · from ${defaultBranch}` : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <FormErrorSummary errors={formErrors} />
          <div className="grid gap-1">
            <Label htmlFor="issue-branch-name">
              {t('repository.detailPage.branchName')}
              <RequiredMark />
            </Label>
            <Input
              id="issue-branch-name"
              aria-required
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? 'issue-branch-name-error' : undefined}
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
            />
            {nameError ? (
              <p id="issue-branch-name-error" className="text-xs text-destructive">
                {nameError}
              </p>
            ) : null}
          </div>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={sendToAgent}
              onChange={(event) => setSendToAgent(event.target.checked)}
            />
            {t('contextBus.sendIssueToAgent', { defaultValue: 'Send issue to agent' })}
          </label>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setTarget(null)}>
            {t('browser.cancel', { defaultValue: 'Cancel' })}
          </Button>
          <Button disabled={createBranch.isPending} onClick={submit}>
            {t('contextBus.createAndCheckout', { defaultValue: 'Create & checkout' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

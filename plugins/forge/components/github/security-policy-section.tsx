import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Button } from '@dockflow/lib/components/ui/button';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { defaultSecurityPolicy } from '@dockflow/lib/default-security-policy';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useTRPC } from '@dockflow/sdk/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SECURITY_POLICY_PATHS } from '../../functions/github-security';
import { githubErrorToast } from './github-error-toast';
import { MarkdownBody } from './markdown-body';
import { SecuritySectionScroll } from './security-section-scroll';
import { SettingsSection } from './settings-section';
import { selectClassName } from './shared';
import { splitRepo } from './split-repo';
import { ToggleRow } from './toggle-row';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

export function SecurityPolicySection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const query = useQuery(trpc.integrations.githubSecurityPolicy.queryOptions({ owner, repo }));
  const policy = query.data?.policy ?? null;
  const [draft, setDraft] = useState('');
  const [path, setPath] = useState<(typeof SECURITY_POLICY_PATHS)[number]>('SECURITY.md');
  const [editing, setEditing] = useState(false);
  const [policySubmitted, setPolicySubmitted] = useState(false);
  useEffect(() => {
    if (query.data && !editing) {
      setDraft(policy?.content ?? defaultSecurityPolicy());
      if (policy) setPath(policy.path as (typeof SECURITY_POLICY_PATHS)[number]);
    }
  }, [query.data, policy, editing]);

  const save = useMutation(
    trpc.integrations.githubSaveSecurityPolicy.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.security.policySaved') });
        setEditing(false);
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotSavePolicy')),
    }),
  );
  const setReporting = useMutation(
    trpc.integrations.githubSetPrivateVulnerabilityReporting.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({
          title: variables.enabled
            ? t('repository.security.privateReportingEnabled')
            : t('repository.security.privateReportingDisabled'),
        });
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotChangePrivateReporting')),
    }),
  );

  if (query.isPending)
    return (
      <SecuritySectionScroll>
        <Skeleton className="h-40 w-full" />
      </SecuritySectionScroll>
    );
  if (query.isError)
    return (
      <SecuritySectionScroll>
        <PanelError
          title={t('repository.security.couldNotLoadPolicy')}
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      </SecuritySectionScroll>
    );

  const policyErrors = policySubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-security-policy',
            label: t('repository.security.policyMarkdown'),
            value: draft,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const policyError = policyErrors[0];
  const submitPolicy = () => {
    setPolicySubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'github-security-policy',
          label: t('repository.security.policyMarkdown'),
          value: draft,
        },
      ],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    save.mutate({ owner, repo, path, content: draft, sha: policy?.sha });
  };

  return (
    <SecuritySectionScroll>
      <SettingsSection
        title={t('repository.security.privateReporting')}
        description={t('repository.security.privateReportingDescription')}
      >
        {query.data.privateReporting === null ? (
          <p className="text-sm text-muted-foreground">
            {query.data.privateReportingUnavailable ??
              t('repository.security.privateReportingUnavailable')}
          </p>
        ) : (
          <ToggleRow
            label={t('repository.security.enabled')}
            checked={query.data.privateReporting}
            disabled={setReporting.isPending}
            onChange={(enabled) => setReporting.mutate({ owner, repo, enabled })}
          />
        )}
      </SettingsSection>
      <SettingsSection
        title={
          policy
            ? t('repository.security.policyTitlePath', { path: policy.path })
            : t('repository.security.policyTitle')
        }
        description={
          policy ? t('repository.security.policyShown') : t('repository.security.policyNoneYet')
        }
      >
        {!policy ? (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            {t('repository.security.location')}
            <select
              aria-label={t('repository.security.policyLocation')}
              className={selectClassName}
              value={path}
              onChange={(event) =>
                setPath(event.target.value as (typeof SECURITY_POLICY_PATHS)[number])
              }
            >
              {SECURITY_POLICY_PATHS.map((candidate) => (
                <option key={candidate} value={candidate}>
                  {candidate}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {editing || !policy ? (
          <>
            <FormErrorSummary errors={policyErrors} />
            <span className="grid gap-1">
              <label htmlFor="github-security-policy" className="text-xs text-muted-foreground">
                {t('repository.security.policyMarkdown')}
                <RequiredMark />
              </label>
              <Textarea
                id="github-security-policy"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                    event.preventDefault();
                    submitPolicy();
                  }
                }}
                rows={14}
                className="font-mono text-xs"
                aria-required="true"
                aria-invalid={!!policyError}
                aria-describedby={policyError ? 'github-security-policy-error' : undefined}
              />
              {policyError ? (
                <span id="github-security-policy-error" className="text-xs text-destructive">
                  {policyError.message}
                </span>
              ) : null}
            </span>
            <div className="flex justify-end gap-2">
              {policy ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPolicySubmitted(false);
                    setEditing(false);
                  }}
                >
                  {t('repository.cancel')}
                </Button>
              ) : null}
              <Button size="sm" disabled={save.isPending} onClick={submitPolicy}>
                {save.isPending
                  ? t('repository.saving')
                  : policy
                    ? t('repository.security.savePolicy')
                    : t('repository.security.createPolicy')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <MarkdownBody text={policy.content} />
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setPolicySubmitted(false);
                  setEditing(true);
                }}
              >
                {t('repository.security.editPolicy')}
              </Button>
            </div>
          </>
        )}
      </SettingsSection>
    </SecuritySectionScroll>
  );
}

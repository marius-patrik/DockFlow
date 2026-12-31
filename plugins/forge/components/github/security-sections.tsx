import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { defaultSecurityPolicy } from '@dockflow/plugin-forge/functions/default-security-policy';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SECURITY_POLICY_PATHS } from '../../functions/github-security';
import { getForgeHost } from '../forge-host/get-forge-host';
import {
  githubErrorToast,
  MarkdownBody,
  relativeTime,
  SettingsSection,
  selectClassName,
  splitRepo,
  ToggleChips,
  ToggleRow,
  useInvalidateGitHub,
} from './shared';

/**
 * Security tab sections beyond alerts (parity slice 12,
 * .agents/requirements/github.md §15): policy + private reporting, advisories,
 * dependency graph + Dependabot config, CodeQL default setup, and
 * delegated push-protection bypass requests. All data flows through
 * the githubSecurity* procedures (packages/server/src/github-security.ts).
 */

export const STATE_KEYS: Record<string, string> = {
  open: 'repository.security.stateOpen',
  dismissed: 'repository.security.stateDismissed',
  fixed: 'repository.security.stateFixed',
  resolved: 'repository.security.stateResolved',
  all: 'repository.security.stateAllShort',
  draft: 'repository.security.stateDraft',
  triage: 'repository.security.stateTriage',
  published: 'repository.security.statePublished',
  closed: 'repository.security.stateClosed',
  approved: 'repository.security.stateApproved',
  denied: 'repository.security.stateDenied',
  expired: 'repository.security.stateExpired',
};

/** Localise a GitHub security state value; unknown values pass through raw. */
export function securityStateLabel(t: (key: string) => string, value: string): string {
  const key = STATE_KEYS[value];
  return key ? t(key) : value;
}

export const SEVERITY_KEYS: Record<string, string> = {
  critical: 'repository.security.severityCritical',
  high: 'repository.security.severityHigh',
  medium: 'repository.security.severityMedium',
  moderate: 'repository.security.severityModerate',
  low: 'repository.security.severityLow',
};

/** Localise a GitHub severity value; unknown values pass through raw. */
export function securitySeverityLabel(t: (key: string) => string, value: string): string {
  const key = SEVERITY_KEYS[value.toLowerCase()];
  return key ? t(key) : value;
}

export function SecurityUnavailable({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="grid justify-items-start gap-1 px-2 py-3">
      <ShieldAlert className="size-5 text-muted-foreground" />
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{detail}</p>
    </div>
  );
}

export function SecuritySectionScroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollArea className="min-h-0 min-w-0 flex-1">
      <div className="grid gap-3 p-3">{children}</div>
    </ScrollArea>
  );
}

export function SecurityPolicySection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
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
            <ChoiceSelect
              aria-label={t('repository.security.policyLocation')}
              className={selectClassName}
              value={path}
              onValueChange={(event) => setPath(event as (typeof SECURITY_POLICY_PATHS)[number])}
            >
              {SECURITY_POLICY_PATHS.map((candidate) => (
                <option key={candidate} value={candidate}>
                  {candidate}
                </option>
              ))}
            </ChoiceSelect>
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

export const ECOSYSTEMS = [
  'npm',
  'pip',
  'maven',
  'nuget',
  'composer',
  'go',
  'rust',
  'rubygems',
  'erlang',
  'actions',
  'pub',
  'swift',
  'other',
] as const;

export type AdvisoryStateFilter = 'all' | 'draft' | 'triage' | 'published' | 'closed';

export function AdvisoriesSection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [state, setState] = useState<AdvisoryStateFilter>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [advisorySubmitted, setAdvisorySubmitted] = useState(false);
  const [form, setForm] = useState({
    summary: '',
    description: '',
    severity: 'medium' as 'critical' | 'high' | 'medium' | 'low',
    cweIds: '',
    ecosystem: 'npm' as (typeof ECOSYSTEMS)[number],
    packageName: '',
    vulnerableRange: '',
    patchedVersions: '',
  });
  const query = useQuery(
    trpc.integrations.githubAdvisories.queryOptions({
      owner,
      repo,
      state: state === 'all' ? undefined : state,
    }),
  );
  const resetForm = () => {
    setAdvisorySubmitted(false);
    setEditingId(null);
    setForm({
      summary: '',
      description: '',
      severity: 'medium',
      cweIds: '',
      ecosystem: 'npm',
      packageName: '',
      vulnerableRange: '',
      patchedVersions: '',
    });
  };
  const payload = () => ({
    owner,
    repo,
    summary: form.summary.trim(),
    description: form.description,
    severity: form.severity,
    cweIds: form.cweIds,
    vulnerabilities: form.packageName.trim()
      ? [
          {
            ecosystem: form.ecosystem,
            name: form.packageName.trim(),
            vulnerableVersionRange: form.vulnerableRange.trim() || undefined,
            patchedVersions: form.patchedVersions.trim() || undefined,
          },
        ]
      : [],
  });
  const create = useMutation(
    trpc.integrations.githubCreateAdvisory.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.security.draftAdvisoryCreated') });
        resetForm();
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotCreateAdvisory')),
    }),
  );
  const update = useMutation(
    trpc.integrations.githubUpdateAdvisory.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({
          title:
            variables.state === 'published'
              ? t('repository.security.advisoryPublished')
              : variables.state === 'closed'
                ? t('repository.security.advisoryClosed')
                : t('repository.security.advisorySaved'),
        });
        resetForm();
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotUpdateAdvisory')),
    }),
  );
  const requestCve = useMutation(
    trpc.integrations.githubRequestAdvisoryCve.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.security.cveRequested') });
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotRequestCve')),
    }),
  );

  const advisoryErrors = advisorySubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-advisory-summary',
            label: t('repository.security.advisorySummary'),
            value: form.summary,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const advisoryError = advisoryErrors[0];
  const submitAdvisory = () => {
    setAdvisorySubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'github-advisory-summary',
          label: t('repository.security.advisorySummary'),
          value: form.summary,
        },
      ],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    if (editingId) update.mutate({ ...payload(), ghsaId: editingId });
    else create.mutate(payload());
  };

  return (
    <SecuritySectionScroll>
      <div className="flex flex-wrap items-center gap-2">
        <ToggleChips
          ariaLabel={t('repository.security.advisoryState')}
          options={[
            ['all', t('repository.security.stateAllShort')],
            ['draft', t('repository.security.stateDraft')],
            ['triage', t('repository.security.stateTriage')],
            ['published', t('repository.security.statePublished')],
            ['closed', t('repository.security.stateClosed')],
          ]}
          value={state}
          onChange={setState}
        />
      </div>
      {query.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : query.isError ? (
        <PanelError
          title={t('repository.security.couldNotLoadAdvisories')}
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : query.data.unavailable ? (
        <SecurityUnavailable
          title={t('repository.security.advisoriesNotAvailable')}
          detail={query.data.unavailable}
        />
      ) : query.data.items.length === 0 ? (
        <div className="grid justify-items-start gap-1 px-2 py-3">
          <ShieldCheck className="size-5 text-success" />
          <p className="text-sm font-medium">
            {state === 'all'
              ? t('repository.security.noAdvisories')
              : t('repository.security.noAdvisoriesInState', {
                  state: securityStateLabel(t, state).toLowerCase(),
                })}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('repository.security.draftAdvisoryHint')}
          </p>
        </div>
      ) : (
        <div className="grid gap-1">
          {query.data.items.map((advisory) => (
            <div key={advisory.ghsaId} className="min-w-0 rounded-md border border-border">
              <Button
                variant="row"
                size="sm"
                type="button"
                aria-expanded={expanded === advisory.ghsaId}
                className="flex w-full min-w-0 items-start gap-2 px-3 py-2 text-start hover:bg-accent"
                onClick={() => setExpanded(expanded === advisory.ghsaId ? null : advisory.ghsaId)}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 truncate text-sm font-medium">{advisory.summary}</span>
                    {advisory.severity ? (
                      <Badge variant="outline">{securitySeverityLabel(t, advisory.severity)}</Badge>
                    ) : null}
                    <Badge variant="secondary">{securityStateLabel(t, advisory.state)}</Badge>
                    {advisory.cveId ? <Badge variant="outline">{advisory.cveId}</Badge> : null}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t('repository.security.advisoryUpdated', {
                      ghsaId: advisory.ghsaId,
                      time: relativeTime(advisory.updatedAt),
                    })}
                  </span>
                </span>
              </Button>
              {expanded === advisory.ghsaId ? (
                <div className="grid gap-2 border-t border-border px-3 py-2">
                  <MarkdownBody text={advisory.description} empty={t('repository.noDescription')} />
                  {advisory.vulnerabilities.map((vuln) => (
                    <p
                      key={`${vuln.ecosystem}:${vuln.name}`}
                      className="text-xs text-muted-foreground"
                    >
                      {vuln.ecosystem} · {vuln.name}
                      {vuln.vulnerableVersionRange
                        ? ` · ${t('repository.security.vulnerableRange', { range: vuln.vulnerableVersionRange })}`
                        : ''}
                      {vuln.patchedVersions
                        ? ` · ${t('repository.security.patchedIn', { versions: vuln.patchedVersions })}`
                        : ''}
                    </p>
                  ))}
                  {advisory.cweIds.length ? (
                    <p className="text-xs text-muted-foreground">{advisory.cweIds.join(', ')}</p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setAdvisorySubmitted(false);
                        setEditingId(advisory.ghsaId);
                        setForm({
                          summary: advisory.summary,
                          description: advisory.description,
                          severity: (advisory.severity as typeof form.severity) ?? 'medium',
                          cweIds: advisory.cweIds.join(', '),
                          ecosystem:
                            (advisory.vulnerabilities[0]?.ecosystem as typeof form.ecosystem) ??
                            'npm',
                          packageName: advisory.vulnerabilities[0]?.name ?? '',
                          vulnerableRange:
                            advisory.vulnerabilities[0]?.vulnerableVersionRange ?? '',
                          patchedVersions: advisory.vulnerabilities[0]?.patchedVersions ?? '',
                        });
                      }}
                    >
                      {t('repository.edit')}…
                    </Button>
                    {advisory.state !== 'published' ? (
                      <Button
                        size="sm"
                        disabled={update.isPending}
                        onClick={() =>
                          update.mutate({
                            owner,
                            repo,
                            ghsaId: advisory.ghsaId,
                            summary: advisory.summary,
                            description: advisory.description,
                            severity:
                              (advisory.severity as typeof form.severity | null) ?? undefined,
                            cweIds: advisory.cweIds.join(', '),
                            vulnerabilities: advisory.vulnerabilities
                              .filter((vuln) => vuln.name)
                              .map((vuln) => ({
                                ecosystem: vuln.ecosystem as (typeof ECOSYSTEMS)[number],
                                name: vuln.name,
                                vulnerableVersionRange: vuln.vulnerableVersionRange || undefined,
                                patchedVersions: vuln.patchedVersions || undefined,
                              })),
                            state: 'published',
                          })
                        }
                      >
                        {t('repository.security.publish')}
                      </Button>
                    ) : null}
                    {!advisory.cveId && advisory.state !== 'closed' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={requestCve.isPending}
                        onClick={() => requestCve.mutate({ owner, repo, ghsaId: advisory.ghsaId })}
                      >
                        {t('repository.security.requestCve')}
                      </Button>
                    ) : null}
                    {advisory.state !== 'closed' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={update.isPending}
                        onClick={() =>
                          update.mutate({
                            owner,
                            repo,
                            ghsaId: advisory.ghsaId,
                            summary: advisory.summary,
                            description: advisory.description,
                            cweIds: advisory.cweIds.join(', '),
                            vulnerabilities: [],
                            state: 'closed',
                          })
                        }
                      >
                        {t('repository.security.close')}
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
      <SettingsSection
        title={
          editingId
            ? t('repository.security.editAdvisory', { id: editingId })
            : t('repository.security.newDraftAdvisory')
        }
        description={t('repository.security.advisoryDraftDescription')}
      >
        <FormErrorSummary errors={advisoryErrors} />
        <span className="grid gap-1">
          <label htmlFor="github-advisory-summary" className="text-xs text-muted-foreground">
            {t('repository.security.advisorySummary')}
            <RequiredMark />
          </label>
          <Input
            id="github-advisory-summary"
            placeholder={t('repository.security.summary')}
            value={form.summary}
            onChange={(event) => setForm({ ...form, summary: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                submitAdvisory();
              }
            }}
            aria-required="true"
            aria-invalid={!!advisoryError}
            aria-describedby={advisoryError ? 'github-advisory-summary-error' : undefined}
          />
          {advisoryError ? (
            <span id="github-advisory-summary-error" className="text-xs text-destructive">
              {advisoryError.message}
            </span>
          ) : null}
        </span>
        <Textarea
          aria-label={t('repository.security.advisoryDescription')}
          placeholder={t('repository.security.advisoryDescriptionPlaceholder')}
          value={form.description}
          onChange={(event) => setForm({ ...form, description: event.target.value })}
          rows={5}
        />
        <div className="flex flex-wrap items-center gap-2">
          <ChoiceSelect
            aria-label={t('repository.security.severity')}
            className={selectClassName}
            value={form.severity}
            onValueChange={(event) => setForm({ ...form, severity: event as typeof form.severity })}
          >
            {['critical', 'high', 'medium', 'low'].map((severity) => (
              <option key={severity} value={severity}>
                {securitySeverityLabel(t, severity)}
              </option>
            ))}
          </ChoiceSelect>
          <Input
            aria-label={t('repository.security.cweIds')}
            placeholder={t('repository.security.cwePlaceholder')}
            className="w-56"
            value={form.cweIds}
            onChange={(event) => setForm({ ...form, cweIds: event.target.value })}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ChoiceSelect
            aria-label={t('repository.security.packageEcosystem')}
            className={selectClassName}
            value={form.ecosystem}
            onValueChange={(event) =>
              setForm({ ...form, ecosystem: event as typeof form.ecosystem })
            }
          >
            {ECOSYSTEMS.map((ecosystem) => (
              <option key={ecosystem} value={ecosystem}>
                {ecosystem}
              </option>
            ))}
          </ChoiceSelect>
          <Input
            aria-label={t('repository.security.affectedPackage')}
            placeholder={t('repository.security.affectedPackagePlaceholder')}
            className="w-48"
            value={form.packageName}
            onChange={(event) => setForm({ ...form, packageName: event.target.value })}
          />
          <Input
            aria-label={t('repository.security.vulnerableVersionRange')}
            placeholder={t('repository.security.vulnerablePlaceholder')}
            className="w-40"
            value={form.vulnerableRange}
            onChange={(event) => setForm({ ...form, vulnerableRange: event.target.value })}
          />
          <Input
            aria-label={t('repository.security.patchedVersions')}
            placeholder={t('repository.security.patchedPlaceholder')}
            className="w-36"
            value={form.patchedVersions}
            onChange={(event) => setForm({ ...form, patchedVersions: event.target.value })}
          />
        </div>
        <div className="flex justify-end gap-2">
          {editingId ? (
            <Button size="sm" variant="outline" onClick={resetForm}>
              {t('repository.security.cancelEdit')}
            </Button>
          ) : null}
          <Button
            size="sm"
            disabled={create.isPending || update.isPending}
            onClick={submitAdvisory}
          >
            {editingId
              ? t('repository.security.saveAdvisory')
              : t('repository.security.createDraft')}
          </Button>
        </div>
      </SettingsSection>
    </SecuritySectionScroll>
  );
}

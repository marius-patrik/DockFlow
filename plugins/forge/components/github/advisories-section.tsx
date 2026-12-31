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
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { githubErrorToast } from './github-error-toast';
import { MarkdownBody } from './markdown-body';
import { relativeTime } from './relative-time';
import { SecuritySectionScroll } from './security-section-scroll';
import { type AdvisoryStateFilter, ECOSYSTEMS } from './security-sections';
import { securitySeverityLabel } from './security-severity-label';
import { securityStateLabel } from './security-state-label';
import { SecurityUnavailable } from './security-unavailable';
import { SettingsSection } from './settings-section';
import { selectClassName } from './shared';
import { splitRepo } from './split-repo';
import { ToggleChips } from './toggle-chips';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

export function AdvisoriesSection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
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

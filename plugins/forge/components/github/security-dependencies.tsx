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
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { defaultDependabotConfig } from '@dockflow/plugin-forge/functions/default-dependabot-config';
import { validateDependabotConfig } from '@dockflow/plugin-forge/functions/validate-dependabot-config';
import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getForgeHost } from '../forge-host/get-forge-host';
import {
  SecuritySectionScroll as SectionScroll,
  securitySeverityLabel,
  securityStateLabel,
  SecurityUnavailable as Unavailable,
} from './security-sections';
import {
  githubErrorToast,
  relativeTime,
  SettingsSection,
  selectClassName,
  splitRepo,
  ToggleChips,
  ToggleRow,
  useInvalidateGitHub,
} from './shared';

/**
 * Security tab dependency/CodeQL/bypass sections (parity slice 12,
 * .agents/requirements/github.md §15). Policy + advisories live in
 * security-sections.tsx; shared section chrome comes from there.
 */

export function DependenciesSection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [search, setSearch] = useState('');
  const [base, setBase] = useState('');
  const [head, setHead] = useState('');
  const [reviewRange, setReviewRange] = useState<string | null>(null);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const graph = useQuery(trpc.integrations.githubDependencyGraph.queryOptions({ owner, repo }));
  const config = useQuery(trpc.integrations.githubDependabotConfig.queryOptions({ owner, repo }));
  const review = useQuery({
    ...trpc.integrations.githubDependencyReview.queryOptions({
      owner,
      repo,
      basehead: reviewRange ?? 'main...main',
    }),
    enabled: reviewRange !== null,
  });
  const [configDraft, setConfigDraft] = useState('');
  const [configEditing, setConfigEditing] = useState(false);
  useEffect(() => {
    if (config.data && !configEditing) {
      setConfigDraft(config.data.config?.content ?? defaultDependabotConfig());
    }
  }, [config.data, configEditing]);
  const saveConfig = useMutation(
    trpc.integrations.githubSaveDependabotConfig.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.security.dependabotConfigSaved') });
        setConfigEditing(false);
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotSaveDependabotConfig')),
    }),
  );
  const reviewErrors = reviewSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'dependency-review-base',
            label: t('repository.security.baseRef'),
            value: base,
          },
          {
            fieldId: 'dependency-review-head',
            label: t('repository.security.headRef'),
            value: head,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const submitReview = () => {
    setReviewSubmitted(true);
    const errors = validateRequiredText(
      [
        { fieldId: 'dependency-review-base', label: t('repository.security.baseRef'), value: base },
        { fieldId: 'dependency-review-head', label: t('repository.security.headRef'), value: head },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    setReviewRange(`${base.trim()}...${head.trim()}`);
  };
  const problems = validateDependabotConfig(configDraft);
  const packages = (graph.data?.graph?.packages ?? []).filter(
    (pkg) =>
      !search.trim() ||
      pkg.name.toLowerCase().includes(search.trim().toLowerCase()) ||
      (pkg.purl ?? '').toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <SectionScroll>
      <SettingsSection
        title={t('repository.security.dependencyGraph')}
        description={t('repository.security.dependencyGraphDescription')}
      >
        {graph.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : graph.isError ? (
          <PanelError
            title={t('repository.security.couldNotLoadDependencyGraph')}
            error={graph.error}
            onRetry={() => void graph.refetch()}
          />
        ) : graph.data.unavailable || !graph.data.graph ? (
          <Unavailable
            title={t('repository.security.dependencyGraphNotAvailable')}
            detail={graph.data.unavailable ?? t('repository.security.enableDependencyGraph')}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                {t('repository.security.packagesCount', { count: graph.data.graph.total })}
              </Badge>
              {graph.data.graph.truncated ? (
                <span className="text-xs text-muted-foreground">
                  {t('repository.security.showingFirst', {
                    count: graph.data.graph.packages.length,
                  })}
                </span>
              ) : null}
              <Input
                aria-label={t('repository.security.filterPackages')}
                placeholder={t('repository.security.filterPackagesPlaceholder')}
                className="ms-auto w-52"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="grid max-h-72 gap-0.5 overflow-auto">
              {packages.map((pkg) => (
                <div
                  key={`${pkg.name}@${pkg.version}`}
                  className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{pkg.name}</span>
                  <span className="text-xs text-muted-foreground">{pkg.version}</span>
                  {pkg.license ? <Badge variant="outline">{pkg.license}</Badge> : null}
                </div>
              ))}
              {packages.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">
                  {t('repository.security.noPackagesMatch')}
                </p>
              ) : null}
            </div>
          </>
        )}
      </SettingsSection>
      <SettingsSection
        title={t('repository.security.dependencyReview')}
        description={t('repository.security.dependencyReviewDescription')}
      >
        <FormErrorSummary errors={reviewErrors} />
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-1">
            <label htmlFor="dependency-review-base" className="text-xs text-muted-foreground">
              {t('repository.security.baseRef')}
              <RequiredMark />
            </label>
            <Input
              id="dependency-review-base"
              aria-required
              aria-invalid={
                reviewErrors.some((e) => e.fieldId === 'dependency-review-base') || undefined
              }
              aria-describedby={
                reviewErrors.some((e) => e.fieldId === 'dependency-review-base')
                  ? 'dependency-review-base-error'
                  : undefined
              }
              placeholder={t('repository.security.baseRef')}
              className="w-40"
              value={base}
              onChange={(event) => setBase(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && submitReview()}
            />
            {reviewErrors
              .filter((e) => e.fieldId === 'dependency-review-base')
              .map((e) => (
                <p
                  key={e.fieldId}
                  id="dependency-review-base-error"
                  className="text-xs text-destructive"
                >
                  {e.message}
                </p>
              ))}
          </div>
          <span className="pb-2 text-xs text-muted-foreground">…</span>
          <div className="grid gap-1">
            <label htmlFor="dependency-review-head" className="text-xs text-muted-foreground">
              {t('repository.security.headRef')}
              <RequiredMark />
            </label>
            <Input
              id="dependency-review-head"
              aria-required
              aria-invalid={
                reviewErrors.some((e) => e.fieldId === 'dependency-review-head') || undefined
              }
              aria-describedby={
                reviewErrors.some((e) => e.fieldId === 'dependency-review-head')
                  ? 'dependency-review-head-error'
                  : undefined
              }
              placeholder={t('repository.security.headRef')}
              className="w-40"
              value={head}
              onChange={(event) => setHead(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && submitReview()}
            />
            {reviewErrors
              .filter((e) => e.fieldId === 'dependency-review-head')
              .map((e) => (
                <p
                  key={e.fieldId}
                  id="dependency-review-head-error"
                  className="text-xs text-destructive"
                >
                  {e.message}
                </p>
              ))}
          </div>
          <Button size="sm" disabled={review.isFetching} onClick={submitReview}>
            {review.isFetching
              ? t('repository.security.reviewing')
              : t('repository.security.review')}
          </Button>
        </div>
        {reviewRange && review.isError ? (
          <PanelError
            title={t('repository.security.dependencyReviewFailed')}
            error={review.error}
            onRetry={() => void review.refetch()}
          />
        ) : reviewRange && review.data?.unavailable ? (
          <p className="text-sm text-muted-foreground">{review.data.unavailable}</p>
        ) : reviewRange && review.data?.review ? (
          <>
            <p className="text-sm">
              {t('repository.security.reviewSummary', {
                added: review.data.review.summary.added,
                removed: review.data.review.summary.removed,
              })}
              {review.data.review.summary.vulnerable
                ? t('repository.security.reviewVulnerable', {
                    count: review.data.review.summary.vulnerable,
                  })
                : ''}
            </p>
            <div className="grid max-h-56 gap-0.5 overflow-auto">
              {review.data.review.changes.map((change) => (
                <div
                  key={`${change.changeType}:${change.ecosystem}:${change.name}@${change.version}`}
                  className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent"
                >
                  <Badge variant={change.changeType === 'added' ? 'secondary' : 'outline'}>
                    {change.changeType === 'added'
                      ? t('repository.security.changeAdded')
                      : change.changeType === 'removed'
                        ? t('repository.security.changeRemoved')
                        : change.changeType}
                  </Badge>
                  <span className="min-w-0 flex-1 truncate">
                    {change.name} <span className="text-muted-foreground">{change.version}</span>
                  </span>
                  {change.vulnerabilities.map((vuln) => (
                    <Badge key={vuln.advisoryGhsaId ?? vuln.advisorySummary} variant="outline">
                      {vuln.severity
                        ? securitySeverityLabel(t, vuln.severity)
                        : t('repository.security.vulnerable')}
                    </Badge>
                  ))}
                </div>
              ))}
              {review.data.review.changes.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">
                  {t('repository.security.noDependencyChanges')}
                </p>
              ) : null}
            </div>
          </>
        ) : null}
      </SettingsSection>
      <SettingsSection
        title={t('repository.security.dependabotUpdates')}
        description={t('repository.security.dependabotUpdatesDescription')}
      >
        {config.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : config.isError ? (
          <PanelError
            title={t('repository.security.couldNotLoadDependabotConfig')}
            error={config.error}
            onRetry={() => void config.refetch()}
          />
        ) : configEditing || !config.data.config ? (
          <>
            {!config.data.config ? (
              <p className="text-sm text-muted-foreground">
                {t('repository.security.noDependabotConfig')}
              </p>
            ) : null}
            <Textarea
              aria-label={t('repository.security.dependabotConfigYaml')}
              value={configDraft}
              onChange={(event) => setConfigDraft(event.target.value)}
              rows={10}
              className="font-mono text-xs"
            />
            {problems.map((problem) => (
              <p key={problem} className="text-xs text-destructive">
                {problem}
              </p>
            ))}
            <div className="flex justify-end gap-2">
              {config.data.config ? (
                <Button size="sm" variant="outline" onClick={() => setConfigEditing(false)}>
                  {t('repository.cancel')}
                </Button>
              ) : null}
              <Button
                size="sm"
                disabled={problems.length > 0 || saveConfig.isPending}
                onClick={() =>
                  saveConfig.mutate({
                    owner,
                    repo,
                    content: configDraft,
                    sha: config.data.config?.sha,
                  })
                }
              >
                {saveConfig.isPending
                  ? t('repository.saving')
                  : config.data.config
                    ? t('repository.security.saveConfig')
                    : t('repository.security.createConfig')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <pre className="max-h-56 overflow-auto rounded-md bg-muted/40 px-3 py-2 font-mono text-caption leading-prose">
              {config.data.config.content}
            </pre>
            {config.data.problems.map((problem) => (
              <p key={problem} className="text-xs text-destructive">
                {problem}
              </p>
            ))}
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setConfigEditing(true)}>
                {t('repository.security.editConfig')}
              </Button>
            </div>
          </>
        )}
      </SettingsSection>
    </SectionScroll>
  );
}

export function CodeqlSection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const query = useQuery(trpc.integrations.githubCodeqlSetup.queryOptions({ owner, repo }));
  const [querySuite, setQuerySuite] = useState<'default' | 'extended'>('default');
  const [threatModel, setThreatModel] = useState<'remote' | 'remote_and_local'>('remote');
  useEffect(() => {
    if (query.data?.setup) {
      setQuerySuite(query.data.setup.querySuite === 'extended' ? 'extended' : 'default');
      setThreatModel(
        query.data.setup.threatModel === 'remote_and_local' ? 'remote_and_local' : 'remote',
      );
    }
  }, [query.data]);
  const update = useMutation(
    trpc.integrations.githubUpdateCodeqlSetup.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({
          title:
            variables.state === 'configured'
              ? t('repository.security.codeqlEnabled')
              : t('repository.security.codeqlDisabled'),
        });
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotUpdateCodeql')),
    }),
  );

  return (
    <SectionScroll>
      <SettingsSection
        title={t('repository.security.codeqlSetup')}
        description={t('repository.security.codeqlDescription')}
      >
        {query.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : query.isError ? (
          <PanelError
            title={t('repository.security.couldNotLoadCodeql')}
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        ) : query.data.unavailable || !query.data.setup ? (
          <Unavailable
            title={t('repository.security.codeqlNotAvailable')}
            detail={query.data.unavailable ?? t('repository.security.codeqlNeedsAdmin')}
          />
        ) : (
          <>
            <ToggleRow
              label={t('repository.security.defaultSetup')}
              description={
                query.data.setup.languages.length
                  ? `${t('repository.security.languagesList', {
                      languages: query.data.setup.languages.join(', '),
                    })}${query.data.setup.schedule ? ` · ${query.data.setup.schedule}` : ''}`
                  : t('repository.security.languagesDetected')
              }
              checked={query.data.setup.state === 'configured'}
              disabled={update.isPending}
              onChange={(enabled) =>
                update.mutate({
                  owner,
                  repo,
                  state: enabled ? 'configured' : 'not-configured',
                  querySuite,
                  threatModel,
                })
              }
            />
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                {t('repository.security.querySuite')}
                <ChoiceSelect
                  aria-label={t('repository.security.querySuite')}
                  className={selectClassName}
                  value={querySuite}
                  onValueChange={(event) => setQuerySuite(event as 'default' | 'extended')}
                >
                  <option value="default">{t('repository.security.querySuiteDefault')}</option>
                  <option value="extended">{t('repository.security.querySuiteExtended')}</option>
                </ChoiceSelect>
              </label>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                {t('repository.security.threatModel')}
                <ChoiceSelect
                  aria-label={t('repository.security.threatModel')}
                  className={selectClassName}
                  value={threatModel}
                  onValueChange={(event) => setThreatModel(event as 'remote' | 'remote_and_local')}
                >
                  <option value="remote">{t('repository.security.threatRemote')}</option>
                  <option value="remote_and_local">
                    {t('repository.security.threatRemoteLocal')}
                  </option>
                </ChoiceSelect>
              </label>
              <Button
                size="sm"
                variant="outline"
                disabled={update.isPending || query.data.setup.state !== 'configured'}
                onClick={() =>
                  update.mutate({ owner, repo, state: 'configured', querySuite, threatModel })
                }
              >
                {t('repository.security.applyOptions')}
              </Button>
            </div>
            {query.data.setup.updatedAt ? (
              <p className="text-xs text-muted-foreground">
                {t('repository.security.lastUpdated', {
                  time: relativeTime(query.data.setup.updatedAt),
                })}
              </p>
            ) : null}
          </>
        )}
      </SettingsSection>
    </SectionScroll>
  );
}

export type BypassStatusFilter = 'all' | 'open' | 'approved' | 'denied' | 'expired';

export function BypassRequestsSection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [status, setStatus] = useState<BypassStatusFilter>('open');
  const [reviewing, setReviewing] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [messageSubmitted, setMessageSubmitted] = useState(false);
  const query = useQuery(
    trpc.integrations.githubBypassRequests.queryOptions({
      owner,
      repo,
      status: status === 'all' ? undefined : status,
    }),
  );
  const review = useMutation(
    trpc.integrations.githubReviewBypassRequest.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({
          title:
            variables.decision === 'approve'
              ? t('repository.security.bypassApproved')
              : t('repository.security.bypassDenied'),
        });
        setReviewing(null);
        setMessage('');
        setMessageSubmitted(false);
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotReviewBypass')),
    }),
  );

  const messageErrors = messageSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'bypass-review-message',
            label: t('repository.security.reviewMessage'),
            value: message,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const submitBypassReview = (number: number, decision: 'approve' | 'reject') => {
    setMessageSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'bypass-review-message',
          label: t('repository.security.reviewMessage'),
          value: message,
        },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) {
      focusFormField(first);
      return;
    }
    review.mutate({ owner, repo, number, decision, message: message.trim() });
  };

  return (
    <SectionScroll>
      <div className="flex flex-wrap items-center gap-2">
        <ToggleChips
          ariaLabel={t('repository.security.bypassStatus')}
          options={[
            ['open', t('repository.security.stateOpen')],
            ['approved', t('repository.security.stateApproved')],
            ['denied', t('repository.security.stateDenied')],
            ['expired', t('repository.security.stateExpired')],
            ['all', t('repository.security.stateAllShort')],
          ]}
          value={status}
          onChange={setStatus}
        />
        <span className="text-xs text-muted-foreground">{t('repository.security.bypassHint')}</span>
      </div>
      {query.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : query.isError ? (
        <PanelError
          title={t('repository.security.couldNotLoadBypass')}
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : query.data.unavailable ? (
        <Unavailable
          title={t('repository.security.bypassNotAvailable')}
          detail={query.data.unavailable}
        />
      ) : query.data.items.length === 0 ? (
        <div className="grid justify-items-start gap-1 px-2 py-3">
          <ShieldCheck className="size-5 text-success" />
          <p className="text-sm font-medium">
            {status === 'all'
              ? t('repository.security.noRequests')
              : t('repository.security.noRequestsInState', {
                  state: securityStateLabel(t, status).toLowerCase(),
                })}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('repository.security.bypassEmptyHint')}
          </p>
        </div>
      ) : (
        <div className="grid gap-1">
          {query.data.items.map((request) => (
            <div
              key={request.id || request.number}
              className="grid gap-1 rounded-md border border-border px-3 py-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">
                  #{request.number} · {request.requester}
                </span>
                <Badge variant="secondary">{securityStateLabel(t, request.status)}</Badge>
                {request.secretTypes.map((secretType) => (
                  <Badge key={secretType} variant="outline">
                    {secretType}
                  </Badge>
                ))}
                <span className="ms-auto text-xs text-muted-foreground">
                  {relativeTime(request.createdAt)}
                  {request.expiresAt
                    ? ` · ${t('repository.security.expires', { time: relativeTime(request.expiresAt) })}`
                    : ''}
                </span>
              </div>
              {request.locations.length ? (
                <p className="font-mono text-caption text-muted-foreground">
                  {request.locations.join('\n')}
                </p>
              ) : null}
              {request.comment ? (
                <p className="text-sm whitespace-pre-wrap">{request.comment}</p>
              ) : null}
              {request.responses.map((response) => (
                <p key={response.id} className="text-xs text-muted-foreground">
                  {response.reviewer} · {securityStateLabel(t, response.status)} ·{' '}
                  {relativeTime(response.createdAt)}
                </p>
              ))}
              {request.status === 'open' ? (
                reviewing === request.number ? (
                  <div className="grid gap-2">
                    <FormErrorSummary errors={messageErrors} />
                    <label
                      htmlFor="bypass-review-message"
                      className="text-xs text-muted-foreground"
                    >
                      {t('repository.security.reviewMessage')}
                      <RequiredMark />
                    </label>
                    <Textarea
                      id="bypass-review-message"
                      aria-required
                      aria-invalid={messageErrors.length > 0 || undefined}
                      aria-describedby={
                        messageErrors.length > 0 ? 'bypass-review-message-error' : undefined
                      }
                      placeholder={t('repository.security.reviewMessagePlaceholder')}
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      rows={2}
                    />
                    {messageErrors.map((e) => (
                      <p
                        key={e.fieldId}
                        id="bypass-review-message-error"
                        className="text-xs text-destructive"
                      >
                        {e.message}
                      </p>
                    ))}
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setReviewing(null)}>
                        {t('repository.cancel')}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={review.isPending}
                        onClick={() => submitBypassReview(request.number, 'reject')}
                      >
                        {t('repository.security.deny')}
                      </Button>
                      <Button
                        size="sm"
                        disabled={review.isPending}
                        onClick={() => submitBypassReview(request.number, 'approve')}
                      >
                        {t('repository.security.approveBypass')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      className={cn('h-7')}
                      onClick={() => {
                        setReviewing(request.number);
                        setMessage('');
                        setMessageSubmitted(false);
                      }}
                    >
                      {t('repository.security.reviewEllipsis')}
                    </Button>
                  </div>
                )
              ) : null}
            </div>
          ))}
        </div>
      )}
    </SectionScroll>
  );
}

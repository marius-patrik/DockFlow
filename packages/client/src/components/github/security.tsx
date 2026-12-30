import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { ChevronDown, ChevronRight, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelError } from '@/components/panel-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useTRPC } from '@/lib/trpc';
import { AdvisoriesSection } from './advisories-section';
import { BypassRequestsSection } from './bypass-requests-section';
import { CodeqlSection } from './codeql-section';
import { DependenciesSection } from './dependencies-section';
import { githubErrorToast } from './github-error-toast';
import { relativeTime } from './relative-time';
import { SecurityPolicySection } from './security-policy-section';
import { securitySeverityLabel } from './security-severity-label';
import { securityStateLabel } from './security-state-label';
import { selectClassName } from './shared';
import { splitRepo } from './split-repo';
import { ToggleChips } from './toggle-chips';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

type AlertKind = 'dependabot' | 'code-scanning' | 'secret-scanning';
type AlertState = 'open' | 'dismissed' | 'fixed' | 'resolved' | 'all';

const KIND_KEYS: Record<AlertKind, string> = {
  dependabot: 'Dependabot',
  'code-scanning': 'repository.security.kindCodeScanning',
  'secret-scanning': 'repository.security.kindSecretScanning',
};

/** Dismissal reasons GitHub accepts per alert kind. */
const DISMISS_REASONS: Record<AlertKind, Array<[string, string]>> = {
  dependabot: [
    ['fix_started', 'repository.security.reasonFixStarted'],
    ['inaccurate', 'repository.security.reasonInaccurate'],
    ['no_bandwidth', 'repository.security.reasonNoBandwidth'],
    ['not_used', 'repository.security.reasonNotUsed'],
    ['tolerable_risk', 'repository.security.reasonTolerableRisk'],
  ],
  'code-scanning': [
    ['wont_fix', 'repository.security.reasonWontFix'],
    ['false_positive', 'repository.security.reasonFalsePositive'],
    ['used_in_tests', 'repository.security.reasonUsedInTests'],
  ],
  'secret-scanning': [
    ['false_positive', 'repository.security.reasonFalsePositive'],
    ['wont_fix', 'repository.security.reasonWontFix'],
    ['revoked', 'repository.security.reasonRevoked'],
    ['used_in_tests', 'repository.security.reasonUsedInTests'],
  ],
};

function severityClass(severity: string | null | undefined): string {
  switch ((severity ?? '').toLowerCase()) {
    case 'critical':
      return 'border-destructive/60 text-destructive';
    case 'high':
      return 'border-warning/60 text-warning';
    case 'medium':
    case 'moderate':
      return 'border-warning/40 text-warning/80';
    case 'low':
      return 'border-info/60 text-info';
    default:
      return '';
  }
}

function detailText(detail: unknown): string {
  if (typeof detail === 'string') return detail;
  if (detail && typeof detail === 'object') return JSON.stringify(detail, null, 2);
  return '';
}

function SecurityAlertsSection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const kindLabel = (value: AlertKind) =>
    value === 'dependabot' ? 'Dependabot' : t(KIND_KEYS[value]);
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [kind, setKind] = useState<AlertKind>('dependabot');
  const [state, setState] = useState<AlertState>('open');
  const [expanded, setExpanded] = useState<number | null>(null);
  const [dismissing, setDismissing] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');
  const alerts = useQuery(
    trpc.integrations.githubSecurityAlerts.queryOptions({
      owner,
      repo,
      kind,
      state: state === 'all' ? undefined : state,
    }),
  );
  const dismiss = useMutation(
    trpc.integrations.githubDismissSecurityAlert.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.security.alertDismissed') });
        setDismissing(null);
        setReason('');
        setComment('');
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotDismissAlert')),
    }),
  );

  const createFixPr = useMutation(
    trpc.integrations.githubDependabotCreateFixPr.mutationOptions({
      onSuccess: (result) => {
        toast.add({
          title: t('repository.security.fixPrCreated', { number: result.number }),
        });
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotCreateFixPr')),
    }),
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 px-3 pt-2">
        <ToggleChips
          ariaLabel={t('repository.security.alertKind')}
          options={[
            ['dependabot', kindLabel('dependabot')],
            ['code-scanning', kindLabel('code-scanning')],
            ['secret-scanning', kindLabel('secret-scanning')],
          ]}
          value={kind}
          onChange={(next) => {
            setKind(next);
            setState('open');
            setExpanded(null);
          }}
        />
        <select
          aria-label={t('repository.security.alertState')}
          className={cn(selectClassName, 'ms-auto')}
          value={state}
          onChange={(event) => setState(event.target.value as AlertState)}
        >
          <option value="open">{t('repository.security.stateOpen')}</option>
          {kind === 'secret-scanning' ? (
            <option value="resolved">{t('repository.security.stateResolved')}</option>
          ) : (
            <>
              <option value="dismissed">{t('repository.security.stateDismissed')}</option>
              <option value="fixed">{t('repository.security.stateFixed')}</option>
            </>
          )}
          <option value="all">{t('repository.security.stateAll')}</option>
        </select>
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {alerts.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : alerts.isError ? (
            <PanelError
              title={t('repository.security.couldNotLoadAlerts', { kind: kindLabel(kind) })}
              error={alerts.error}
              onRetry={() => void alerts.refetch()}
            />
          ) : alerts.data.unavailable ? (
            <div className="grid justify-items-start gap-1 px-2 py-3">
              <ShieldAlert className="size-5 text-muted-foreground" />
              <p className="text-sm font-medium">
                {t('repository.security.kindNotAvailable', { kind: kindLabel(kind) })}
              </p>
              <p className="max-w-md text-sm text-muted-foreground">
                {typeof alerts.data.unavailable === 'string'
                  ? alerts.data.unavailable
                  : t('repository.security.kindUnavailableDetail', { kind: kindLabel(kind) })}
              </p>
            </div>
          ) : alerts.data.items.length === 0 ? (
            <div className="grid justify-items-start gap-1 px-2 py-3">
              <ShieldCheck className="size-5 text-success" />
              <p className="text-sm font-medium">
                {state === 'all'
                  ? t('repository.security.noAlerts', { kind: kindLabel(kind) })
                  : t('repository.security.noAlertsInState', {
                      state: securityStateLabel(t, state).toLowerCase(),
                      kind: kindLabel(kind),
                    })}
              </p>
              <p className="text-sm text-muted-foreground">
                {state === 'open'
                  ? t('repository.security.nothingNeedsAttention')
                  : t('repository.security.tryAnotherState')}
              </p>
            </div>
          ) : (
            alerts.data.items.map((alert) => {
              const detail = detailText(alert.detail);
              const isOpen = expanded === alert.number;
              return (
                <div key={alert.number} className="min-w-0">
                  <Button
                    variant="row"
                    size="sm"
                    type="button"
                    aria-expanded={isOpen}
                    className="flex w-full min-w-0 items-start gap-2 rounded-md px-2 py-2 text-start hover:bg-accent"
                    onClick={() => setExpanded(isOpen ? null : alert.number)}
                  >
                    {isOpen ? (
                      <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground rtl:-scale-x-100" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 truncate text-sm font-medium">
                          {alert.summary ||
                            t('repository.security.alertNumber', { number: alert.number })}
                        </span>
                        {alert.severity ? (
                          <Badge variant="outline" className={severityClass(alert.severity)}>
                            {securitySeverityLabel(t, alert.severity)}
                          </Badge>
                        ) : null}
                        <Badge variant="secondary">{securityStateLabel(t, alert.state)}</Badge>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t('repository.security.openedUpdated', {
                          number: alert.number,
                          opened: relativeTime(alert.createdAt),
                          updated: relativeTime(alert.updatedAt),
                        })}
                      </span>
                    </span>
                  </Button>
                  {isOpen ? (
                    <div className="ms-6 grid gap-2 border-s border-border py-2 ps-3">
                      {detail ? (
                        detail.startsWith('{') ? (
                          <pre className="max-h-64 overflow-auto rounded-md bg-muted/40 px-3 py-2 font-mono text-caption leading-prose">
                            {detail}
                          </pre>
                        ) : (
                          <p className="text-sm whitespace-pre-wrap">{detail}</p>
                        )
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          {t('repository.security.noFurtherDetail')}
                        </p>
                      )}
                      {alert.state === 'open' ? (
                        <span className="flex flex-wrap gap-2">
                          {kind === 'dependabot' ? (
                            <Button
                              size="sm"
                              className="h-7"
                              disabled={createFixPr.isPending}
                              onClick={() =>
                                createFixPr.mutate({ owner, repo, number: alert.number })
                              }
                            >
                              {createFixPr.isPending
                                ? t('repository.security.creatingFixPr')
                                : t('repository.security.createFixPr')}
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7"
                            onClick={() => {
                              setDismissing(alert.number);
                              setReason(DISMISS_REASONS[kind][0]?.[0] ?? '');
                              setComment('');
                            }}
                          >
                            {t('repository.security.dismissAlertEllipsis')}
                          </Button>
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>

      <Dialog open={dismissing !== null} onOpenChange={(open) => !open && setDismissing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t('repository.security.dismissAlertTitle', {
                kind: kindLabel(kind),
                number: dismissing,
              })}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <label className="grid gap-1 text-xs text-muted-foreground">
              {t('repository.security.reason')}
              <select
                aria-label={t('repository.security.dismissalReason')}
                className={cn(selectClassName, 'h-8')}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              >
                {DISMISS_REASONS[kind].map(([value, label]) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                ))}
              </select>
            </label>
            <Textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder={t('repository.security.commentOptional')}
              aria-label={t('repository.security.dismissalComment')}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDismissing(null)}>
              {t('repository.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={dismissing === null || dismiss.isPending}
              onClick={() =>
                dismissing !== null &&
                dismiss.mutate({
                  owner,
                  repo,
                  kind,
                  number: dismissing,
                  reason: reason || undefined,
                  comment: comment.trim() || undefined,
                })
              }
            >
              {dismiss.isPending
                ? t('repository.security.dismissing')
                : t('repository.security.dismissAlert')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type SecuritySection = 'alerts' | 'policy' | 'advisories' | 'dependencies' | 'codeql' | 'bypass';

/** Security tab: alerts plus policy/advisories/dependencies/CodeQL/bypass (slice 12). */
export function SecurityTab({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const [section, setSection] = useState<SecuritySection>('alerts');
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 px-3 pt-2">
        <ToggleChips
          ariaLabel={t('repository.security.section')}
          options={[
            ['alerts', t('repository.security.sectionAlerts')],
            ['policy', t('repository.security.sectionPolicy')],
            ['advisories', t('repository.security.sectionAdvisories')],
            ['dependencies', t('repository.security.sectionDependencies')],
            ['codeql', 'CodeQL'],
            ['bypass', t('repository.security.sectionBypass')],
          ]}
          value={section}
          onChange={setSection}
        />
      </div>
      {section === 'alerts' ? <SecurityAlertsSection fullName={fullName} /> : null}
      {section === 'policy' ? <SecurityPolicySection fullName={fullName} /> : null}
      {section === 'advisories' ? <AdvisoriesSection fullName={fullName} /> : null}
      {section === 'dependencies' ? <DependenciesSection fullName={fullName} /> : null}
      {section === 'codeql' ? <CodeqlSection fullName={fullName} /> : null}
      {section === 'bypass' ? <BypassRequestsSection fullName={fullName} /> : null}
    </div>
  );
}

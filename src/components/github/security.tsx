import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { ChevronDown, ChevronRight, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { PanelError } from '@/components/PanelStates';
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
import { BypassRequestsSection, CodeqlSection, DependenciesSection } from './security-dependencies';
import { AdvisoriesSection, SecurityPolicySection } from './security-sections';
import {
  githubErrorToast,
  relativeTime,
  selectClassName,
  splitRepo,
  ToggleChips,
  useInvalidateGitHub,
} from './shared';

type AlertKind = 'dependabot' | 'code-scanning' | 'secret-scanning';
type AlertState = 'open' | 'dismissed' | 'fixed' | 'resolved' | 'all';

const KIND_LABELS: Record<AlertKind, string> = {
  dependabot: 'Dependabot',
  'code-scanning': 'Code scanning',
  'secret-scanning': 'Secret scanning',
};

/** Dismissal reasons GitHub accepts per alert kind. */
const DISMISS_REASONS: Record<AlertKind, Array<[string, string]>> = {
  dependabot: [
    ['fix_started', 'Fix started'],
    ['inaccurate', 'Inaccurate'],
    ['no_bandwidth', 'No bandwidth'],
    ['not_used', 'Not used'],
    ['tolerable_risk', 'Tolerable risk'],
  ],
  'code-scanning': [
    ['wont_fix', "Won't fix"],
    ['false_positive', 'False positive'],
    ['used_in_tests', 'Used in tests'],
  ],
  'secret-scanning': [
    ['false_positive', 'False positive'],
    ['wont_fix', "Won't fix"],
    ['revoked', 'Revoked'],
    ['used_in_tests', 'Used in tests'],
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
        toast.add({ title: 'Alert dismissed' });
        setDismissing(null);
        setReason('');
        setComment('');
        invalidate();
      },
      onError: githubErrorToast('Could not dismiss alert'),
    }),
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 px-3 pt-2">
        <ToggleChips
          ariaLabel="Alert kind"
          options={[
            ['dependabot', KIND_LABELS.dependabot],
            ['code-scanning', KIND_LABELS['code-scanning']],
            ['secret-scanning', KIND_LABELS['secret-scanning']],
          ]}
          value={kind}
          onChange={(next) => {
            setKind(next);
            setState('open');
            setExpanded(null);
          }}
        />
        <select
          aria-label="Alert state"
          className={cn(selectClassName, 'ml-auto')}
          value={state}
          onChange={(event) => setState(event.target.value as AlertState)}
        >
          <option value="open">Open</option>
          {kind === 'secret-scanning' ? (
            <option value="resolved">Resolved</option>
          ) : (
            <>
              <option value="dismissed">Dismissed</option>
              <option value="fixed">Fixed</option>
            </>
          )}
          <option value="all">All states</option>
        </select>
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {alerts.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : alerts.isError ? (
            <PanelError
              title={`Could not load ${KIND_LABELS[kind]} alerts`}
              error={alerts.error}
              onRetry={() => void alerts.refetch()}
            />
          ) : alerts.data.unavailable ? (
            <div className="grid justify-items-start gap-1 px-2 py-3">
              <ShieldAlert className="size-5 text-muted-foreground" />
              <p className="text-sm font-medium">{KIND_LABELS[kind]} is not available here</p>
              <p className="max-w-md text-sm text-muted-foreground">
                {typeof alerts.data.unavailable === 'string'
                  ? alerts.data.unavailable
                  : `${KIND_LABELS[kind]} alerts need the feature enabled for this repository, and access to its security alerts.`}
              </p>
            </div>
          ) : alerts.data.items.length === 0 ? (
            <div className="grid justify-items-start gap-1 px-2 py-3">
              <ShieldCheck className="size-5 text-success" />
              <p className="text-sm font-medium">
                No {state === 'all' ? '' : `${state} `}
                {KIND_LABELS[kind]} alerts
              </p>
              <p className="text-sm text-muted-foreground">
                {state === 'open'
                  ? 'Nothing needs attention right now.'
                  : 'Try another state or alert kind.'}
              </p>
            </div>
          ) : (
            alerts.data.items.map((alert) => {
              const detail = detailText(alert.detail);
              const isOpen = expanded === alert.number;
              return (
                <div key={alert.number} className="min-w-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    className="flex w-full min-w-0 items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-accent"
                    onClick={() => setExpanded(isOpen ? null : alert.number)}
                  >
                    {isOpen ? (
                      <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 truncate text-sm font-medium">
                          {alert.summary || `Alert #${alert.number}`}
                        </span>
                        {alert.severity ? (
                          <Badge variant="outline" className={severityClass(alert.severity)}>
                            {alert.severity}
                          </Badge>
                        ) : null}
                        <Badge variant="secondary">{alert.state}</Badge>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        #{alert.number} · opened {relativeTime(alert.createdAt)} · updated{' '}
                        {relativeTime(alert.updatedAt)}
                      </span>
                    </span>
                  </button>
                  {isOpen ? (
                    <div className="ml-6 grid gap-2 border-l border-border py-2 pl-3">
                      {detail ? (
                        detail.startsWith('{') ? (
                          <pre className="max-h-64 overflow-auto rounded-md bg-muted/40 px-3 py-2 font-mono text-[11px] leading-relaxed">
                            {detail}
                          </pre>
                        ) : (
                          <p className="text-sm whitespace-pre-wrap">{detail}</p>
                        )
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No further detail from GitHub for this alert.
                        </p>
                      )}
                      {alert.state === 'open' ? (
                        <span>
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
                            Dismiss alert…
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
              Dismiss {KIND_LABELS[kind]} alert #{dismissing}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <label className="grid gap-1 text-xs text-muted-foreground">
              Reason
              <select
                aria-label="Dismissal reason"
                className={cn(selectClassName, 'h-8')}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              >
                {DISMISS_REASONS[kind].map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Comment (optional)"
              aria-label="Dismissal comment"
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDismissing(null)}>
              Cancel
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
              {dismiss.isPending ? 'Dismissing…' : 'Dismiss alert'}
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
  const [section, setSection] = useState<SecuritySection>('alerts');
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 px-3 pt-2">
        <ToggleChips
          ariaLabel="Security section"
          options={[
            ['alerts', 'Alerts'],
            ['policy', 'Policy'],
            ['advisories', 'Advisories'],
            ['dependencies', 'Dependencies'],
            ['codeql', 'CodeQL'],
            ['bypass', 'Bypass requests'],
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

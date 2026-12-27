import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { defaultDependabotConfig, validateDependabotConfig } from '@/lib/github-security';
import { useTRPC } from '@/lib/trpc';
import {
  SecuritySectionScroll as SectionScroll,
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
 * docs/parity/github.md §15). Policy + advisories live in
 * security-sections.tsx; shared section chrome comes from there.
 */

export function DependenciesSection({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [search, setSearch] = useState('');
  const [base, setBase] = useState('');
  const [head, setHead] = useState('');
  const [reviewRange, setReviewRange] = useState<string | null>(null);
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
        toast.add({ title: 'Dependabot config saved' });
        setConfigEditing(false);
        invalidate();
      },
      onError: githubErrorToast('Could not save Dependabot config'),
    }),
  );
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
        title="Dependency graph"
        description="Packages GitHub detected from manifests and lockfiles (SPDX SBOM)."
      >
        {graph.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : graph.isError ? (
          <PanelError
            title="Could not load the dependency graph"
            error={graph.error}
            onRetry={() => void graph.refetch()}
          />
        ) : graph.data.unavailable || !graph.data.graph ? (
          <Unavailable
            title="Dependency graph is not available here"
            detail={graph.data.unavailable ?? 'Enable the dependency graph for this repository.'}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{graph.data.graph.total} packages</Badge>
              {graph.data.graph.truncated ? (
                <span className="text-xs text-muted-foreground">
                  Showing the first {graph.data.graph.packages.length}.
                </span>
              ) : null}
              <Input
                aria-label="Filter packages"
                placeholder="Filter packages…"
                className="ml-auto w-52"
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
                <p className="px-2 py-2 text-sm text-muted-foreground">No packages match.</p>
              ) : null}
            </div>
          </>
        )}
      </SettingsSection>
      <SettingsSection
        title="Dependency review"
        description="Dependency changes between two refs, with known vulnerabilities flagged."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Base ref"
            placeholder="Base ref"
            className="w-40"
            value={base}
            onChange={(event) => setBase(event.target.value)}
          />
          <span className="text-xs text-muted-foreground">…</span>
          <Input
            aria-label="Head ref"
            placeholder="Head ref"
            className="w-40"
            value={head}
            onChange={(event) => setHead(event.target.value)}
          />
          <Button
            size="sm"
            disabled={!base.trim() || !head.trim() || review.isFetching}
            onClick={() => setReviewRange(`${base.trim()}...${head.trim()}`)}
          >
            {review.isFetching ? 'Reviewing…' : 'Review'}
          </Button>
        </div>
        {reviewRange && review.isError ? (
          <PanelError
            title="Dependency review failed"
            error={review.error}
            onRetry={() => void review.refetch()}
          />
        ) : reviewRange && review.data?.unavailable ? (
          <p className="text-sm text-muted-foreground">{review.data.unavailable}</p>
        ) : reviewRange && review.data?.review ? (
          <>
            <p className="text-sm">
              {review.data.review.summary.added} added · {review.data.review.summary.removed}{' '}
              removed
              {review.data.review.summary.vulnerable
                ? ` · ${review.data.review.summary.vulnerable} with known vulnerabilities`
                : ''}
            </p>
            <div className="grid max-h-56 gap-0.5 overflow-auto">
              {review.data.review.changes.map((change) => (
                <div
                  key={`${change.changeType}:${change.ecosystem}:${change.name}@${change.version}`}
                  className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent"
                >
                  <Badge variant={change.changeType === 'added' ? 'secondary' : 'outline'}>
                    {change.changeType}
                  </Badge>
                  <span className="min-w-0 flex-1 truncate">
                    {change.name} <span className="text-muted-foreground">{change.version}</span>
                  </span>
                  {change.vulnerabilities.map((vuln) => (
                    <Badge key={vuln.advisoryGhsaId ?? vuln.advisorySummary} variant="outline">
                      {vuln.severity || 'vulnerable'}
                    </Badge>
                  ))}
                </div>
              ))}
              {review.data.review.changes.length === 0 ? (
                <p className="px-2 py-2 text-sm text-muted-foreground">
                  No dependency changes between these refs.
                </p>
              ) : null}
            </div>
          </>
        ) : null}
      </SettingsSection>
      <SettingsSection
        title="Dependabot version updates"
        description=".github/dependabot.yml — scheduled dependency update pull requests."
      >
        {config.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : config.isError ? (
          <PanelError
            title="Could not load the Dependabot config"
            error={config.error}
            onRetry={() => void config.refetch()}
          />
        ) : configEditing || !config.data.config ? (
          <>
            {!config.data.config ? (
              <p className="text-sm text-muted-foreground">
                No config yet — the starter below watches GitHub Actions weekly.
              </p>
            ) : null}
            <Textarea
              aria-label="Dependabot config YAML"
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
                  Cancel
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
                  ? 'Saving…'
                  : config.data.config
                    ? 'Save config'
                    : 'Create config'}
              </Button>
            </div>
          </>
        ) : (
          <>
            <pre className="max-h-56 overflow-auto rounded-md bg-muted/40 px-3 py-2 font-mono text-[11px] leading-relaxed">
              {config.data.config.content}
            </pre>
            {config.data.problems.map((problem) => (
              <p key={problem} className="text-xs text-destructive">
                {problem}
              </p>
            ))}
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setConfigEditing(true)}>
                Edit config…
              </Button>
            </div>
          </>
        )}
      </SettingsSection>
    </SectionScroll>
  );
}

export function CodeqlSection({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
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
              ? 'CodeQL default setup enabled'
              : 'CodeQL default setup disabled',
        });
        invalidate();
      },
      onError: githubErrorToast('Could not update CodeQL setup'),
    }),
  );

  return (
    <SectionScroll>
      <SettingsSection
        title="CodeQL default setup"
        description="GitHub-managed code scanning without a workflow file to maintain."
      >
        {query.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : query.isError ? (
          <PanelError
            title="Could not load CodeQL setup"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        ) : query.data.unavailable || !query.data.setup ? (
          <Unavailable
            title="CodeQL setup is not available here"
            detail={
              query.data.unavailable ?? 'Code scanning needs admin access to this repository.'
            }
          />
        ) : (
          <>
            <ToggleRow
              label="Default setup"
              description={
                query.data.setup.languages.length
                  ? `Languages: ${query.data.setup.languages.join(', ')}${query.data.setup.schedule ? ` · ${query.data.setup.schedule}` : ''}`
                  : 'Languages are detected automatically.'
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
                Query suite
                <select
                  aria-label="Query suite"
                  className={selectClassName}
                  value={querySuite}
                  onChange={(event) => setQuerySuite(event.target.value as 'default' | 'extended')}
                >
                  <option value="default">Default</option>
                  <option value="extended">Extended (more queries)</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                Threat model
                <select
                  aria-label="Threat model"
                  className={selectClassName}
                  value={threatModel}
                  onChange={(event) =>
                    setThreatModel(event.target.value as 'remote' | 'remote_and_local')
                  }
                >
                  <option value="remote">Remote sources only</option>
                  <option value="remote_and_local">Remote + local sources</option>
                </select>
              </label>
              <Button
                size="sm"
                variant="outline"
                disabled={update.isPending || query.data.setup.state !== 'configured'}
                onClick={() =>
                  update.mutate({ owner, repo, state: 'configured', querySuite, threatModel })
                }
              >
                Apply options
              </Button>
            </div>
            {query.data.setup.updatedAt ? (
              <p className="text-xs text-muted-foreground">
                Last updated {relativeTime(query.data.setup.updatedAt)}
              </p>
            ) : null}
          </>
        )}
      </SettingsSection>
    </SectionScroll>
  );
}

type BypassStatusFilter = 'all' | 'open' | 'approved' | 'denied' | 'expired';

export function BypassRequestsSection({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [status, setStatus] = useState<BypassStatusFilter>('open');
  const [reviewing, setReviewing] = useState<number | null>(null);
  const [message, setMessage] = useState('');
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
          title: variables.decision === 'approve' ? 'Bypass approved' : 'Bypass denied',
        });
        setReviewing(null);
        setMessage('');
        invalidate();
      },
      onError: githubErrorToast('Could not review bypass request'),
    }),
  );

  return (
    <SectionScroll>
      <div className="flex flex-wrap items-center gap-2">
        <ToggleChips
          ariaLabel="Bypass request status"
          options={[
            ['open', 'Open'],
            ['approved', 'Approved'],
            ['denied', 'Denied'],
            ['expired', 'Expired'],
            ['all', 'All'],
          ]}
          value={status}
          onChange={setStatus}
        />
        <span className="text-xs text-muted-foreground">
          Delegated push-protection bypass requests awaiting a reviewer.
        </span>
      </div>
      {query.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : query.isError ? (
        <PanelError
          title="Could not load bypass requests"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : query.data.unavailable ? (
        <Unavailable
          title="Bypass requests are not available here"
          detail={query.data.unavailable}
        />
      ) : query.data.items.length === 0 ? (
        <div className="grid justify-items-start gap-1 px-2 py-3">
          <ShieldCheck className="size-5 text-success" />
          <p className="text-sm font-medium">No {status === 'all' ? '' : `${status} `}requests</p>
          <p className="text-sm text-muted-foreground">
            Requests appear when delegated bypass is enabled and a push is blocked.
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
                <Badge variant="secondary">{request.status}</Badge>
                {request.secretTypes.map((secretType) => (
                  <Badge key={secretType} variant="outline">
                    {secretType}
                  </Badge>
                ))}
                <span className="ml-auto text-xs text-muted-foreground">
                  {relativeTime(request.createdAt)}
                  {request.expiresAt ? ` · expires ${relativeTime(request.expiresAt)}` : ''}
                </span>
              </div>
              {request.locations.length ? (
                <p className="font-mono text-[11px] text-muted-foreground">
                  {request.locations.join('\n')}
                </p>
              ) : null}
              {request.comment ? (
                <p className="text-sm whitespace-pre-wrap">{request.comment}</p>
              ) : null}
              {request.responses.map((response) => (
                <p key={response.id} className="text-xs text-muted-foreground">
                  {response.reviewer} · {response.status} · {relativeTime(response.createdAt)}
                </p>
              ))}
              {request.status === 'open' ? (
                reviewing === request.number ? (
                  <div className="grid gap-2">
                    <Textarea
                      aria-label="Review message"
                      placeholder="Review message (required, kept in the audit log)"
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      rows={2}
                    />
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setReviewing(null)}>
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={!message.trim() || review.isPending}
                        onClick={() =>
                          review.mutate({
                            owner,
                            repo,
                            number: request.number,
                            decision: 'reject',
                            message: message.trim(),
                          })
                        }
                      >
                        Deny
                      </Button>
                      <Button
                        size="sm"
                        disabled={!message.trim() || review.isPending}
                        onClick={() =>
                          review.mutate({
                            owner,
                            repo,
                            number: request.number,
                            decision: 'approve',
                            message: message.trim(),
                          })
                        }
                      >
                        Approve bypass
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
                      }}
                    >
                      Review…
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

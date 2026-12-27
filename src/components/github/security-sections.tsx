import { useMutation, useQuery } from '@tanstack/react-query';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { defaultSecurityPolicy, SECURITY_POLICY_PATHS } from '@/lib/github-security';
import { useTRPC } from '@/lib/trpc';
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
 * docs/parity/github.md §15): policy + private reporting, advisories,
 * dependency graph + Dependabot config, CodeQL default setup, and
 * delegated push-protection bypass requests. All data flows through
 * the githubSecurity* procedures (src/server/github-security.ts).
 */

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
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const query = useQuery(trpc.integrations.githubSecurityPolicy.queryOptions({ owner, repo }));
  const policy = query.data?.policy ?? null;
  const [draft, setDraft] = useState('');
  const [path, setPath] = useState<(typeof SECURITY_POLICY_PATHS)[number]>('SECURITY.md');
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (query.data && !editing) {
      setDraft(policy?.content ?? defaultSecurityPolicy());
      if (policy) setPath(policy.path as (typeof SECURITY_POLICY_PATHS)[number]);
    }
  }, [query.data, policy, editing]);

  const save = useMutation(
    trpc.integrations.githubSaveSecurityPolicy.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'Security policy saved' });
        setEditing(false);
        invalidate();
      },
      onError: githubErrorToast('Could not save security policy'),
    }),
  );
  const setReporting = useMutation(
    trpc.integrations.githubSetPrivateVulnerabilityReporting.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({
          title: variables.enabled
            ? 'Private vulnerability reporting enabled'
            : 'Private vulnerability reporting disabled',
        });
        invalidate();
      },
      onError: githubErrorToast('Could not change private vulnerability reporting'),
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
          title="Could not load the security policy"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      </SecuritySectionScroll>
    );

  return (
    <SecuritySectionScroll>
      <SettingsSection
        title="Private vulnerability reporting"
        description="Let researchers report vulnerabilities privately instead of opening public issues."
      >
        {query.data.privateReporting === null ? (
          <p className="text-sm text-muted-foreground">
            {query.data.privateReportingUnavailable ??
              'Not available for this repository (needs admin access).'}
          </p>
        ) : (
          <ToggleRow
            label="Enabled"
            checked={query.data.privateReporting}
            disabled={setReporting.isPending}
            onChange={(enabled) => setReporting.mutate({ owner, repo, enabled })}
          />
        )}
      </SettingsSection>
      <SettingsSection
        title={policy ? `Security policy (${policy.path})` : 'Security policy'}
        description={
          policy
            ? 'Shown to anyone reporting a vulnerability.'
            : 'No policy file yet — create one so reporters know how to reach you.'
        }
      >
        {!policy ? (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Location
            <select
              aria-label="Policy location"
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
            <Textarea
              aria-label="Security policy markdown"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={14}
              className="font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              {policy ? (
                <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              ) : null}
              <Button
                size="sm"
                disabled={save.isPending || !draft.trim()}
                onClick={() => save.mutate({ owner, repo, path, content: draft, sha: policy?.sha })}
              >
                {save.isPending ? 'Saving…' : policy ? 'Save policy' : 'Create policy'}
              </Button>
            </div>
          </>
        ) : (
          <>
            <MarkdownBody text={policy.content} />
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                Edit policy…
              </Button>
            </div>
          </>
        )}
      </SettingsSection>
    </SecuritySectionScroll>
  );
}

const ECOSYSTEMS = [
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

type AdvisoryStateFilter = 'all' | 'draft' | 'triage' | 'published' | 'closed';

export function AdvisoriesSection({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [state, setState] = useState<AdvisoryStateFilter>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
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
        toast.add({ title: 'Draft advisory created' });
        resetForm();
        invalidate();
      },
      onError: githubErrorToast('Could not create advisory'),
    }),
  );
  const update = useMutation(
    trpc.integrations.githubUpdateAdvisory.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({
          title:
            variables.state === 'published'
              ? 'Advisory published'
              : variables.state === 'closed'
                ? 'Advisory closed'
                : 'Advisory saved',
        });
        resetForm();
        invalidate();
      },
      onError: githubErrorToast('Could not update advisory'),
    }),
  );
  const requestCve = useMutation(
    trpc.integrations.githubRequestAdvisoryCve.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'CVE requested from GitHub' });
        invalidate();
      },
      onError: githubErrorToast('Could not request a CVE'),
    }),
  );

  return (
    <SecuritySectionScroll>
      <div className="flex flex-wrap items-center gap-2">
        <ToggleChips
          ariaLabel="Advisory state"
          options={[
            ['all', 'All'],
            ['draft', 'Draft'],
            ['triage', 'Triage'],
            ['published', 'Published'],
            ['closed', 'Closed'],
          ]}
          value={state}
          onChange={setState}
        />
      </div>
      {query.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : query.isError ? (
        <PanelError
          title="Could not load advisories"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : query.data.unavailable ? (
        <SecurityUnavailable
          title="Advisories are not available here"
          detail={query.data.unavailable}
        />
      ) : query.data.items.length === 0 ? (
        <div className="grid justify-items-start gap-1 px-2 py-3">
          <ShieldCheck className="size-5 text-success" />
          <p className="text-sm font-medium">No {state === 'all' ? '' : `${state} `}advisories</p>
          <p className="text-sm text-muted-foreground">
            Draft one below when you are fixing a vulnerability privately.
          </p>
        </div>
      ) : (
        <div className="grid gap-1">
          {query.data.items.map((advisory) => (
            <div key={advisory.ghsaId} className="min-w-0 rounded-md border border-border">
              <button
                type="button"
                aria-expanded={expanded === advisory.ghsaId}
                className="flex w-full min-w-0 items-start gap-2 px-3 py-2 text-left hover:bg-accent"
                onClick={() => setExpanded(expanded === advisory.ghsaId ? null : advisory.ghsaId)}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 truncate text-sm font-medium">{advisory.summary}</span>
                    {advisory.severity ? (
                      <Badge variant="outline">{advisory.severity}</Badge>
                    ) : null}
                    <Badge variant="secondary">{advisory.state}</Badge>
                    {advisory.cveId ? <Badge variant="outline">{advisory.cveId}</Badge> : null}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {advisory.ghsaId} · updated {relativeTime(advisory.updatedAt)}
                  </span>
                </span>
              </button>
              {expanded === advisory.ghsaId ? (
                <div className="grid gap-2 border-t border-border px-3 py-2">
                  <MarkdownBody text={advisory.description} empty="No description." />
                  {advisory.vulnerabilities.map((vuln) => (
                    <p
                      key={`${vuln.ecosystem}:${vuln.name}`}
                      className="text-xs text-muted-foreground"
                    >
                      {vuln.ecosystem} · {vuln.name}
                      {vuln.vulnerableVersionRange
                        ? ` · vulnerable ${vuln.vulnerableVersionRange}`
                        : ''}
                      {vuln.patchedVersions ? ` · patched in ${vuln.patchedVersions}` : ''}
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
                      Edit…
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
                        Publish
                      </Button>
                    ) : null}
                    {!advisory.cveId && advisory.state !== 'closed' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={requestCve.isPending}
                        onClick={() => requestCve.mutate({ owner, repo, ghsaId: advisory.ghsaId })}
                      >
                        Request CVE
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
                        Close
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
        title={editingId ? `Edit advisory ${editingId}` : 'New draft advisory'}
        description="Drafts stay private to repository admins and collaborators until published."
      >
        <Input
          aria-label="Advisory summary"
          placeholder="Summary"
          value={form.summary}
          onChange={(event) => setForm({ ...form, summary: event.target.value })}
        />
        <Textarea
          aria-label="Advisory description"
          placeholder="Description (markdown): impact, affected versions, workarounds…"
          value={form.description}
          onChange={(event) => setForm({ ...form, description: event.target.value })}
          rows={5}
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Severity"
            className={selectClassName}
            value={form.severity}
            onChange={(event) =>
              setForm({ ...form, severity: event.target.value as typeof form.severity })
            }
          >
            {['critical', 'high', 'medium', 'low'].map((severity) => (
              <option key={severity} value={severity}>
                {severity}
              </option>
            ))}
          </select>
          <Input
            aria-label="CWE ids"
            placeholder="CWE ids, e.g. CWE-79, CWE-89"
            className="w-56"
            value={form.cweIds}
            onChange={(event) => setForm({ ...form, cweIds: event.target.value })}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Package ecosystem"
            className={selectClassName}
            value={form.ecosystem}
            onChange={(event) =>
              setForm({ ...form, ecosystem: event.target.value as typeof form.ecosystem })
            }
          >
            {ECOSYSTEMS.map((ecosystem) => (
              <option key={ecosystem} value={ecosystem}>
                {ecosystem}
              </option>
            ))}
          </select>
          <Input
            aria-label="Affected package"
            placeholder="Affected package (optional)"
            className="w-48"
            value={form.packageName}
            onChange={(event) => setForm({ ...form, packageName: event.target.value })}
          />
          <Input
            aria-label="Vulnerable version range"
            placeholder="Vulnerable, e.g. < 1.2.3"
            className="w-40"
            value={form.vulnerableRange}
            onChange={(event) => setForm({ ...form, vulnerableRange: event.target.value })}
          />
          <Input
            aria-label="Patched versions"
            placeholder="Patched, e.g. 1.2.3"
            className="w-36"
            value={form.patchedVersions}
            onChange={(event) => setForm({ ...form, patchedVersions: event.target.value })}
          />
        </div>
        <div className="flex justify-end gap-2">
          {editingId ? (
            <Button size="sm" variant="outline" onClick={resetForm}>
              Cancel edit
            </Button>
          ) : null}
          <Button
            size="sm"
            disabled={!form.summary.trim() || create.isPending || update.isPending}
            onClick={() =>
              editingId
                ? update.mutate({ ...payload(), ghsaId: editingId })
                : create.mutate(payload())
            }
          >
            {editingId ? 'Save advisory' : 'Create draft'}
          </Button>
        </div>
      </SettingsSection>
    </SecuritySectionScroll>
  );
}

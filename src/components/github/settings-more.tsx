import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { formatAbsoluteDateTime } from '@/lib/date-time/format-absolute-date-time';
import { useTRPC } from '@/lib/trpc';
import {
  githubErrorToast,
  relativeTime,
  SettingsSection,
  selectClassName,
  splitRepo,
  ToggleRow,
  useInvalidateGitHub,
} from './shared';

/** Deploy keys, Pages, moderation and danger zone (parity slice 7, §16). */

export function DeployKeysSettings({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const keys = useQuery(trpc.integrations.githubDeployKeys.queryOptions(base));
  const [title, setTitle] = useState('');
  const [key, setKey] = useState('');
  const [readOnly, setReadOnly] = useState(true);
  const create = useMutation(
    trpc.integrations.githubCreateDeployKey.mutationOptions({
      onSuccess: () => {
        setTitle('');
        setKey('');
        invalidate();
        toast.add({ title: 'Deploy key added' });
      },
      onError: githubErrorToast('Could not add deploy key'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteDeployKey.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete deploy key'),
    }),
  );

  return (
    <SettingsSection
      title="Deploy keys"
      description="SSH keys with access to this repository only."
    >
      {keys.isPending ? <Skeleton className="h-16" /> : null}
      {keys.isError ? <PanelError title="Deploy keys unavailable" error={keys.error} /> : null}
      {keys.data?.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No deploy keys yet.</p>
      ) : null}
      {keys.data?.items.map((deployKey) => (
        <div key={deployKey.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate font-medium">{deployKey.title}</span>
          <Badge variant="outline">{deployKey.readOnly ? 'read-only' : 'read/write'}</Badge>
          <span className="text-xs text-muted-foreground">
            added {relativeTime(deployKey.createdAt)}
            {deployKey.lastUsed ? ` · used ${relativeTime(deployKey.lastUsed)}` : ''}
          </span>
          <Button
            size="icon"
            variant="ghost"
            aria-label={`Delete deploy key ${deployKey.title}`}
            onClick={() => remove.mutate({ ...base, keyId: deployKey.id })}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      <div className="grid gap-2">
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Title"
          className="h-7"
        />
        <Textarea
          value={key}
          onChange={(event) => setKey(event.target.value)}
          placeholder="ssh-ed25519 AAAA…"
          rows={2}
        />
        <ToggleRow label="Read-only" checked={readOnly} onChange={setReadOnly} />
        <div className="flex justify-end">
          <Button
            size="sm"
            disabled={!title.trim() || key.trim().length < 20 || create.isPending}
            onClick={() =>
              create.mutate({ ...base, title: title.trim(), key: key.trim(), readOnly })
            }
          >
            <Plus className="size-4" /> Add deploy key
          </Button>
        </div>
      </div>
    </SettingsSection>
  );
}

export function PagesSettings({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const pages = useQuery(trpc.integrations.githubPages.queryOptions(base));
  const [branch, setBranch] = useState('main');
  const [path, setPath] = useState<'/' | '/docs'>('/');
  const [cname, setCname] = useState('');
  const upsert = useMutation(
    trpc.integrations.githubUpsertPages.mutationOptions({
      onSuccess: () => {
        invalidate();
        toast.add({ title: 'Pages settings saved' });
      },
      onError: githubErrorToast('Could not save Pages settings'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeletePages.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not disable Pages'),
    }),
  );
  const rebuild = useMutation(
    trpc.integrations.githubRequestPagesBuild.mutationOptions({
      onSuccess: () => toast.add({ title: 'Pages build requested' }),
      onError: githubErrorToast('Could not request Pages build'),
    }),
  );
  const site = pages.data?.site;

  return (
    <SettingsSection title="GitHub Pages" description="Publish a site from this repository.">
      {pages.isPending ? <Skeleton className="h-16" /> : null}
      {pages.isError ? <PanelError title="Pages unavailable" error={pages.error} /> : null}
      {site ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 truncate">{site.url}</span>
          {site.status ? <Badge variant="outline">{site.status}</Badge> : null}
          {site.sourceBranch ? (
            <Badge variant="outline">
              {site.sourceBranch}
              {site.sourcePath}
            </Badge>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => rebuild.mutate(base)}>
            Rebuild
          </Button>
          <Button size="sm" variant="ghost" onClick={() => remove.mutate(base)}>
            Disable
          </Button>
        </div>
      ) : pages.data ? (
        <p className="text-xs text-muted-foreground">Pages is not enabled for this repository.</p>
      ) : null}
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1 text-xs text-muted-foreground">
          Branch
          <Input
            value={branch}
            onChange={(event) => setBranch(event.target.value)}
            className="h-7 w-36"
          />
        </div>
        <div className="grid gap-1 text-xs text-muted-foreground">
          Folder
          <select
            className={selectClassName}
            value={path}
            onChange={(event) => setPath(event.target.value as '/' | '/docs')}
          >
            <option value="/">/ (root)</option>
            <option value="/docs">/docs</option>
          </select>
        </div>
        {site ? (
          <div className="grid gap-1 text-xs text-muted-foreground">
            Custom domain
            <Input
              value={cname}
              onChange={(event) => setCname(event.target.value)}
              placeholder={site.cname ?? 'example.com'}
              className="h-7 w-44"
            />
          </div>
        ) : null}
        <Button
          size="sm"
          disabled={!branch.trim() || upsert.isPending}
          onClick={() =>
            upsert.mutate({
              ...base,
              create: !site,
              buildType: 'legacy',
              sourceBranch: branch.trim(),
              sourcePath: path,
              cname: site ? cname.trim() || null : undefined,
            })
          }
        >
          {site ? 'Save Pages source' : 'Enable Pages'}
        </Button>
      </div>
      {site ? (
        <ToggleRow
          label="Enforce HTTPS"
          checked={site.httpsEnforced ?? false}
          disabled={upsert.isPending}
          onChange={(httpsEnforced) => upsert.mutate({ ...base, httpsEnforced })}
        />
      ) : null}
    </SettingsSection>
  );
}

export function ModerationSettings({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const limits = useQuery(trpc.integrations.githubInteractionLimits.queryOptions(base));
  const setLimits = useMutation(
    trpc.integrations.githubSetInteractionLimits.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not update interaction limits'),
    }),
  );
  return (
    <SettingsSection
      title="Moderation"
      description="Temporary interaction limits for issues, pull requests and comments."
    >
      {limits.isPending ? <Skeleton className="h-10" /> : null}
      {limits.isError ? (
        <PanelError title="Interaction limits unavailable" error={limits.error} />
      ) : null}
      {limits.data ? (
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>
            Who can interact
            {limits.data.expiresAt ? (
              <span className="block text-xs text-muted-foreground">
                expires {formatAbsoluteDateTime(limits.data.expiresAt, i18n.language)}
              </span>
            ) : null}
          </span>
          <select
            className={selectClassName}
            value={limits.data.limit ?? 'no_limit'}
            onChange={(event) =>
              setLimits.mutate({
                ...base,
                limit: event.target.value as
                  | 'existing_users'
                  | 'contributors_only'
                  | 'collaborators_only'
                  | 'no_limit',
                expiry: event.target.value === 'no_limit' ? undefined : 'one_week',
              })
            }
          >
            <option value="no_limit">Everyone</option>
            <option value="existing_users">Existing users only</option>
            <option value="contributors_only">Prior contributors only</option>
            <option value="collaborators_only">Collaborators only</option>
          </select>
        </label>
      ) : null}
    </SettingsSection>
  );
}

export function DangerZone({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const settings = useQuery(trpc.integrations.githubRepoSettings.queryOptions(base));
  const [newOwner, setNewOwner] = useState('');
  const [confirm, setConfirm] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const update = useMutation(
    trpc.integrations.githubUpdateRepoSettings.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not update repository'),
    }),
  );
  const transfer = useMutation(
    trpc.integrations.githubTransferRepo.mutationOptions({
      onSuccess: (result) => {
        setNewOwner('');
        invalidate();
        toast.add({ title: `Repository transferred to ${result.fullName}` });
      },
      onError: githubErrorToast('Could not transfer repository'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteRepo.mutationOptions({
      onSuccess: () => {
        setDeleteOpen(false);
        invalidate();
        toast.add({ title: 'Repository deleted' });
      },
      onError: githubErrorToast('Could not delete repository'),
    }),
  );

  return (
    <section className="rounded-md border border-destructive/50">
      <header className="border-b border-destructive/50 bg-destructive/5 px-3 py-2">
        <h3 className="text-sm font-medium text-destructive">Danger zone</h3>
      </header>
      <div className="grid gap-3 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-sm">
            {settings.data?.archived ? 'Unarchive' : 'Archive'} this repository
            <span className="block text-xs text-muted-foreground">
              Archived repositories are read-only.
            </span>
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={update.isPending || !settings.data}
            onClick={() => update.mutate({ ...base, archived: !settings.data?.archived })}
          >
            {settings.data?.archived ? 'Unarchive' : 'Archive'}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-sm">
            Transfer ownership
            <span className="block text-xs text-muted-foreground">
              Move this repository to another user or organisation.
            </span>
          </p>
          <Input
            value={newOwner}
            onChange={(event) => setNewOwner(event.target.value)}
            placeholder="New owner"
            className="h-7 w-44"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!newOwner.trim() || transfer.isPending}
            onClick={() => transfer.mutate({ ...base, newOwner: newOwner.trim() })}
          >
            Transfer
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-sm">
            Delete this repository
            <span className="block text-xs text-muted-foreground">
              This permanently deletes the repository, issues, pull requests and releases.
            </span>
          </p>
          <Button size="sm" variant="destructive" onClick={() => setDeleteOpen(true)}>
            Delete repository
          </Button>
        </div>
      </div>
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {fullName}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Type <code>{base.repo}</code> to confirm. This cannot be undone.
          </p>
          <Input
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder={base.repo}
            aria-label="Type the repository name to confirm"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={confirm !== base.repo || remove.isPending}
              onClick={() => remove.mutate({ ...base, confirmName: confirm })}
            >
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

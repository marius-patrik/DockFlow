import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Package, Pencil, Plus, Sparkles, Tag, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelError } from '@/components/panel-error';
import { RequiredMark } from '@/components/required-mark';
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
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { defaultCompareTag } from '@/lib/default-compare-tag';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { useTRPC } from '@/lib/trpc';
import { formatBytes } from './format-bytes';
import { githubErrorToast } from './github-error-toast';
import { MarkdownBody } from './markdown-body';
import { relativeTime } from './relative-time';
import { saveBase64Download } from './save-base64-download';
import { selectClassName } from './shared';
import { splitRepo } from './split-repo';
import { useInvalidateGitHub } from './use-invalidate-git-hub';
import { UserChip } from './user-chip';

interface ReleaseShape {
  id: number;
  tag: string;
  name: string | null;
  body: string;
  draft: boolean;
  prerelease: boolean;
  target?: string;
  author: { login: string; avatarUrl: string } | null;
  createdAt: string;
  publishedAt: string | null;
  assets: Array<{
    id: number;
    name: string;
    size: number;
    downloads: number;
  }>;
}

/** Releases tab: detail with rendered notes + asset download, and full
 * create/edit/delete with generated notes and draft publish. */
export function ReleasesTab({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const [editing, setEditing] = useState<ReleaseShape | 'new' | null>(null);
  const releases = useQuery(trpc.integrations.githubReleases.queryOptions(base));

  const done = (title: string, failure: string) => ({
    onSuccess: () => {
      toast.add({ title });
      invalidate();
    },
    onError: githubErrorToast(failure),
  });
  const update = useMutation(
    trpc.integrations.githubUpdateRelease.mutationOptions(
      done(t('repository.releases.releaseUpdated'), t('repository.releases.releaseUpdateFailed')),
    ),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteRelease.mutationOptions(
      done(t('repository.releases.releaseDeleted'), t('repository.releases.releaseDeleteFailed')),
    ),
  );
  const downloadAsset = useMutation(
    trpc.integrations.githubDownloadReleaseAsset.mutationOptions({
      onSuccess: (data) => saveBase64Download(data.filename, data.dataBase64),
      onError: githubErrorToast(t('repository.releases.couldNotDownloadAsset')),
    }),
  );
  const deleteAsset = useMutation(
    trpc.integrations.githubDeleteReleaseAsset.mutationOptions(
      done(t('repository.releases.assetDeleted'), t('repository.releases.assetDeleteFailed')),
    ),
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center px-3 pt-2">
        <Button size="sm" className="ms-auto" onClick={() => setEditing('new')}>
          <Plus className="size-3.5" /> {t('repository.releases.newRelease')}
        </Button>
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-2 p-3">
          {releases.isPending ? (
            <>
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-24 w-full" />
            </>
          ) : releases.isError ? (
            <PanelError title={t('repository.releases.couldNotLoad')} error={releases.error} />
          ) : releases.data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('repository.releases.noReleases')}</p>
          ) : (
            releases.data.items.map((release) => (
              <div key={release.id} className="grid gap-2 rounded-md border border-border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Tag className="size-4 text-muted-foreground" />
                  <span className="font-medium">{release.name || release.tag}</span>
                  <Badge variant="outline">{release.tag}</Badge>
                  {release.draft ? (
                    <Badge variant="secondary">{t('repository.releases.draftBadge')}</Badge>
                  ) : null}
                  {release.prerelease ? (
                    <Badge variant="secondary">{t('repository.releases.prereleaseBadge')}</Badge>
                  ) : null}
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <UserChip user={release.author} /> ·{' '}
                    {release.publishedAt
                      ? t('repository.releases.published', {
                          time: relativeTime(release.publishedAt),
                        })
                      : t('repository.releases.created', {
                          time: relativeTime(release.createdAt),
                        })}
                  </span>
                  <span className="ms-auto flex items-center gap-1">
                    {release.draft ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={update.isPending}
                        onClick={() =>
                          update.mutate({ ...base, releaseId: release.id, draft: false })
                        }
                      >
                        {t('repository.releases.publish')}
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={t('repository.releases.editRelease', { tag: release.tag })}
                      onClick={() => setEditing(release)}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={t('repository.releases.deleteRelease', { tag: release.tag })}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate({ ...base, releaseId: release.id })}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </span>
                </div>
                <MarkdownBody text={release.body} empty={t('repository.releases.noNotes')} />
                <ReleaseCompare
                  fullName={fullName}
                  release={release}
                  releases={releases.data.items}
                />
                {release.assets.length ? (
                  <div className="grid gap-1 border-t border-border pt-2">
                    {release.assets.map((asset) => (
                      <div
                        key={asset.id}
                        className="flex min-w-0 flex-wrap items-center gap-2 text-sm"
                      >
                        <Package className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate">{asset.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {formatBytes(asset.size)} ·{' '}
                          {t('repository.releases.downloads', { count: asset.downloads })}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={downloadAsset.isPending}
                          onClick={() =>
                            downloadAsset.mutate({
                              ...base,
                              assetId: asset.id,
                              name: asset.name,
                            })
                          }
                        >
                          <Download className="size-3.5" /> {t('repository.releases.download')}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={t('repository.releases.deleteAsset', { name: asset.name })}
                          disabled={deleteAsset.isPending}
                          onClick={() => deleteAsset.mutate({ ...base, assetId: asset.id })}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      </ScrollArea>
      <ReleaseDialog fullName={fullName} release={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

/** Compare this release's tag against another tag (default: previous release). */
function ReleaseCompare({
  fullName,
  release,
  releases,
}: {
  fullName: string;
  release: ReleaseShape;
  releases: ReleaseShape[];
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const base = splitRepo(fullName);
  const [open, setOpen] = useState(false);
  const [compareTag, setCompareTag] = useState<string | null>(null);
  const effective = compareTag ?? defaultCompareTag(releases, release.tag);
  const compare = useQuery({
    ...trpc.integrations.githubCompare.queryOptions({
      ...base,
      base: effective ?? release.tag,
      head: release.tag,
    }),
    enabled: open && effective !== null,
  });
  if (releases.length < 2) return null;
  return (
    <div className="grid gap-1.5 border-t border-border pt-2">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <Button size="sm" variant="ghost" onClick={() => setOpen(!open)}>
          {open ? t('repository.releases.hideComparison') : t('repository.releases.compareTags')}
        </Button>
        {open ? (
          <>
            <span className="text-muted-foreground">{t('repository.releases.changesSince')}</span>
            <select
              aria-label={t('repository.releases.tagToCompare')}
              className={selectClassName}
              value={effective ?? ''}
              onChange={(event) => setCompareTag(event.target.value)}
            >
              {releases
                .filter((other) => other.tag !== release.tag)
                .map((other) => (
                  <option key={other.id} value={other.tag}>
                    {other.tag}
                    {other.draft ? t('repository.releases.draftSuffix') : ''}
                  </option>
                ))}
            </select>
            <span className="text-muted-foreground">→ {release.tag}</span>
          </>
        ) : null}
      </div>
      {open ? (
        effective === null ? (
          <p className="text-xs text-muted-foreground">{t('repository.releases.noEarlier')}</p>
        ) : compare.isPending ? (
          <Skeleton className="h-10 w-full" />
        ) : compare.isError ? (
          <PanelError title={t('repository.releases.couldNotCompare')} error={compare.error} />
        ) : (
          <div className="grid gap-1 text-sm">
            <p className="text-xs text-muted-foreground">
              {t('repository.releases.compareSummary', {
                total: compare.data.totalCommits,
                ahead: compare.data.aheadBy,
                behind: compare.data.behindBy,
                files: compare.data.files.length,
                additions: compare.data.files.reduce((sum, file) => sum + file.additions, 0),
                deletions: compare.data.files.reduce((sum, file) => sum + file.deletions, 0),
              })}
            </p>
            {compare.data.commits.slice(0, 20).map((commit) => (
              <div key={commit.sha} className="flex min-w-0 items-center gap-2 text-xs">
                <span className="shrink-0 font-mono text-muted-foreground">
                  {commit.sha.slice(0, 7)}
                </span>
                <span className="min-w-0 flex-1 truncate">{commit.message.split('\n')[0]}</span>
                <UserChip user={commit.author} />
                <span className="shrink-0 text-muted-foreground">{relativeTime(commit.date)}</span>
              </div>
            ))}
            {compare.data.totalCommits > 20 ? (
              <p className="text-xs text-muted-foreground">
                {t('repository.releases.moreCommits', { count: compare.data.totalCommits - 20 })}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-1">
              {compare.data.files.slice(0, 30).map((file) => (
                <Badge key={file.filename} variant="outline" className="px-1.5 font-mono text-mini">
                  {file.filename} +{file.additions} −{file.deletions}
                </Badge>
              ))}
            </div>
          </div>
        )
      ) : null}
    </div>
  );
}

function ReleaseDialog({
  fullName,
  release,
  onClose,
}: {
  fullName: string;
  release: ReleaseShape | 'new' | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const base = splitRepo(fullName);
  const existing = release && release !== 'new' ? release : null;
  const [tag, setTag] = useState('');
  const [target, setTarget] = useState('');
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const [draft, setDraft] = useState(false);
  const [prerelease, setPrerelease] = useState(false);
  const [generateNotes, setGenerateNotes] = useState(false);
  const [seededFor, setSeededFor] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // Seed the form once per opened release (dialog stays mounted).
  const seedKey = release === 'new' ? 'new' : existing ? String(existing.id) : null;
  if (seedKey !== seededFor) {
    setSeededFor(seedKey);
    setTag(existing?.tag ?? '');
    setTarget(existing?.target ?? '');
    setName(existing?.name ?? '');
    setBody(existing?.body ?? '');
    setDraft(existing?.draft ?? false);
    setPrerelease(existing?.prerelease ?? false);
    setGenerateNotes(false);
    setSubmitted(false);
  }

  const finish = (title: string, failure: string) => ({
    onSuccess: () => {
      toast.add({ title });
      invalidate();
      onClose();
    },
    onError: githubErrorToast(failure),
  });
  const create = useMutation(
    trpc.integrations.githubCreateRelease.mutationOptions(
      finish(t('repository.releases.releaseCreated'), t('repository.releases.releaseCreateFailed')),
    ),
  );
  const update = useMutation(
    trpc.integrations.githubUpdateRelease.mutationOptions(
      finish(t('repository.releases.releaseUpdated'), t('repository.releases.releaseUpdateFailed')),
    ),
  );
  const generate = useMutation(
    trpc.integrations.githubGenerateReleaseNotes.mutationOptions({
      onSuccess: (data) => {
        if (data.name && !name.trim()) setName(data.name);
        setBody(data.body);
        toast.add({ title: t('repository.releases.notesGenerated') });
      },
      onError: githubErrorToast(t('repository.releases.couldNotGenerateNotes')),
    }),
  );
  const pending = create.isPending || update.isPending;
  const formErrors = submitted
    ? collectFormErrors([
        {
          fieldId: 'repository-release-tag',
          label: t('repository.releases.tag'),
          message: tag.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const requireTag = () => {
    if (tag.trim()) return true;
    setSubmitted(true);
    focusFormField('repository-release-tag');
    return false;
  };

  return (
    <Dialog open={release !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {existing
              ? t('repository.releases.editRelease', { tag: existing.tag })
              : t('repository.releases.newRelease')}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <FormErrorSummary errors={formErrors} />
          <div className="flex flex-wrap gap-2">
            <div className="grid min-w-0 flex-1 gap-1 text-xs">
              <label htmlFor="repository-release-tag">
                {t('repository.releases.tag')}
                <RequiredMark />
              </label>
              <Input
                id="repository-release-tag"
                value={tag}
                onChange={(event) => setTag(event.target.value)}
                placeholder="v1.0.0"
                aria-required="true"
                aria-invalid={formErrors.length > 0}
                aria-describedby={
                  formErrors.length > 0 ? 'repository-release-tag-error' : undefined
                }
              />
              {formErrors.length > 0 ? (
                <p id="repository-release-tag-error" className="text-destructive">
                  {formErrors[0]?.message}
                </p>
              ) : null}
            </div>
            <div className="grid min-w-0 flex-1 gap-1 text-xs">
              {t('repository.releases.target')}
              <Input
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                placeholder={t('repository.releases.defaultBranch')}
              />
            </div>
          </div>
          <div className="grid gap-1 text-xs">
            {t('repository.releases.releaseTitle')}
            <Input
              aria-label={t('repository.releases.releaseTitle')}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="grid gap-1 text-xs">
            {t('repository.releases.releaseNotes')}
            <Textarea
              aria-label={t('repository.releases.releaseNotes')}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={7}
              disabled={!existing && generateNotes}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={draft}
                onChange={(event) => setDraft(event.target.checked)}
              />
              {t('repository.releases.draft')}
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={prerelease}
                onChange={(event) => setPrerelease(event.target.checked)}
              />
              {t('repository.releases.prerelease')}
            </label>
            {!existing ? (
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={generateNotes}
                  onChange={(event) => setGenerateNotes(event.target.checked)}
                />
                {t('repository.releases.generateAutomatically')}
              </label>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              className="ms-auto"
              disabled={generate.isPending}
              onClick={() => {
                if (!requireTag()) return;
                generate.mutate({ ...base, tag: tag.trim(), target: target.trim() || undefined });
              }}
            >
              <Sparkles className="size-3.5" /> {t('repository.releases.generateNotes')}
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('repository.cancel')}
          </Button>
          <Button
            disabled={pending}
            onClick={() => {
              if (!requireTag()) return;
              return existing
                ? update.mutate({
                    ...base,
                    releaseId: existing.id,
                    tag: tag.trim(),
                    target: target.trim() || undefined,
                    name: name.trim(),
                    body,
                    draft,
                    prerelease,
                  })
                : create.mutate({
                    ...base,
                    tag: tag.trim(),
                    target: target.trim() || undefined,
                    name: name.trim() || undefined,
                    body,
                    draft,
                    prerelease,
                    generateNotes,
                  });
            }}
          >
            {pending
              ? t('repository.saving')
              : existing
                ? t('repository.releases.saveRelease')
                : draft
                  ? t('repository.releases.saveDraft')
                  : t('repository.releases.publishRelease')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

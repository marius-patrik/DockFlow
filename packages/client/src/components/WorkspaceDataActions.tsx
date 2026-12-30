import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { dataJobActions } from '@/lib/async-data-jobs/data-job-actions';
import { queuedJobNotice } from '@/lib/async-data-jobs/queued-job-notice';
import { resolveDataJobMode } from '@/lib/async-data-jobs/resolve-data-job-mode';
import { workspaceErasureBlockedReason } from '@/lib/async-data-jobs/workspace-erasure-blocked-reason';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { useTRPC } from '@/lib/trpc';
import { useSetting } from '../lib/use-setting';

export interface WorkspaceDataTarget {
  id: string;
  name: string;
  slug: string;
  kind: string;
  role: string;
}

/**
 * Preferences → Workspaces: owner-only export + erasure for the
 * selected workspace (database.md §2). Each operation runs
 * immediately or as a background job (`general.dataJobMode` chooses
 * which actions are offered): immediate export downloads the dump,
 * background export queues the artefact job; erasure needs the slug
 * re-typed either way and the server re-checks ownership at queue
 * time and at job execution. A personal workspace erases through
 * Preferences → Account, so only its export is offered here.
 */
export function WorkspaceDataActions({ workspace }: { workspace: WorkspaceDataTarget }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const actions = dataJobActions(resolveDataJobMode(useSetting('general.dataJobMode')));
  const [confirmSlug, setConfirmSlug] = useState('');
  const [queued, setQueued] = useState<string | null>(null);

  const onError = (error: { message: string }) => toast.add({ title: error.message });
  const onQueued = (result: { jobId: number; deduped: boolean }, doneKey: string) => {
    const notice = t(
      queuedJobNotice(result) === 'already-queued' ? 'workspaces.dataJobAlreadyQueued' : doneKey,
      { jobId: result.jobId },
    );
    setQueued(notice);
    toast.add({ title: notice });
  };
  const invalidate = () => {
    fireAndForget(
      'invalidate workspaces queries after erasure',
      queryClient.invalidateQueries(trpc.workspaces.pathFilter()),
    );
  };

  const exportNow = useMutation(
    trpc.workspaces.exportData.mutationOptions({
      onSuccess: (exported) => {
        const blob = new Blob([JSON.stringify(exported, null, 2)], {
          type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `dockflow-workspace-${workspace.slug}-export.json`;
        link.click();
        URL.revokeObjectURL(url);
        toast.add({ title: t('workspaces.dataExportDone', { slug: workspace.slug }) });
      },
      onError,
    }),
  );
  const exportQueued = useMutation(
    trpc.workspaces.exportDataAsync.mutationOptions({
      onSuccess: (result) => onQueued(result, 'workspaces.dataExportQueued'),
      onError,
    }),
  );
  const artefacts = useQuery({
    ...trpc.workspaces.exportArtefacts.queryOptions({ workspaceId: workspace.id }),
    enabled: workspace.role === 'owner',
  });
  const artefactDownload = useMutation(
    trpc.workspaces.exportArtefactDownload.mutationOptions({
      onSuccess: (artefact) => {
        if (artefact.presignedUrl) {
          // Past the in-band cap on object storage: direct transfer
          // from the bucket via the short-lived presigned URL.
          const link = document.createElement('a');
          link.href = artefact.presignedUrl;
          link.download = `dockflow-workspace-${workspace.slug}-export-artefact.json`;
          link.click();
          toast.add({ title: t('workspaces.dataExportDone', { slug: workspace.slug }) });
          return;
        }
        const binary = atob(artefact.dataBase64 ?? '');
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) {
          bytes[index] = binary.charCodeAt(index);
        }
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `dockflow-workspace-${workspace.slug}-export-artefact.json`;
        link.click();
        URL.revokeObjectURL(url);
        toast.add({ title: t('workspaces.dataExportDone', { slug: workspace.slug }) });
      },
      onError,
    }),
  );
  const eraseNow = useMutation(
    trpc.workspaces.erase.mutationOptions({
      onSuccess: () => {
        setConfirmSlug('');
        invalidate();
        toast.add({ title: t('workspaces.dataEraseDone', { slug: workspace.slug }) });
      },
      onError,
    }),
  );
  const eraseQueued = useMutation(
    trpc.workspaces.eraseAsync.mutationOptions({
      onSuccess: (result) => onQueued(result, 'workspaces.dataEraseQueued'),
      onError,
    }),
  );

  if (workspace.role !== 'owner') return null;
  const blocked = workspaceErasureBlockedReason({
    role: workspace.role,
    kind: workspace.kind,
    slug: workspace.slug,
    confirmSlug,
  });
  const busy =
    exportNow.isPending ||
    exportQueued.isPending ||
    eraseNow.isPending ||
    eraseQueued.isPending ||
    artefactDownload.isPending;

  return (
    <section className="grid gap-3">
      <div>
        <h3 className="text-sm font-medium">
          {t('workspaces.dataTitle')} · {workspace.name}
        </h3>
        <p className="text-sm text-muted-foreground">{t('workspaces.dataDescription')}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {actions.immediate ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => exportNow.mutate({ workspaceId: workspace.id })}
          >
            {exportNow.isPending ? t('workspaces.dataExporting') : t('workspaces.dataExportNow')}
          </Button>
        ) : null}
        {actions.background ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => exportQueued.mutate({ workspaceId: workspace.id })}
          >
            {exportQueued.isPending
              ? t('workspaces.dataQueueing')
              : t('workspaces.dataExportQueuedAction')}
          </Button>
        ) : null}
      </div>
      {artefacts.data && artefacts.data.length > 0 ? (
        <div className="grid gap-2">
          <h4 className="text-sm font-medium">{t('workspaces.dataArtefactsTitle')}</h4>
          {artefacts.data.map((artefact) => (
            <div key={artefact.sha256} className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">
                {t('workspaces.dataArtefactMeta', {
                  date: new Date(artefact.createdAt).toLocaleString(),
                  size: artefact.sizeBytes,
                })}
                {artefact.truncated ? ` · ${t('workspaces.dataArtefactTruncated')}` : ''}
              </span>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  artefactDownload.mutate({ workspaceId: workspace.id, sha256: artefact.sha256 })
                }
              >
                {artefactDownload.isPending
                  ? t('workspaces.dataArtefactDownloading')
                  : t('workspaces.dataArtefactDownload')}
              </Button>
            </div>
          ))}
        </div>
      ) : null}
      {workspace.kind === 'personal' ? (
        <p className="text-sm text-muted-foreground">{t('workspaces.dataErasePersonal')}</p>
      ) : (
        <div className="grid gap-2">
          <label htmlFor="workspace-erase-slug" className="grid max-w-sm gap-1 text-xs">
            <span>{t('workspaces.dataEraseSlugLabel', { slug: workspace.slug })}</span>
            <Input
              id="workspace-erase-slug"
              autoComplete="off"
              aria-label={t('workspaces.dataEraseSlugLabel', { slug: workspace.slug })}
              placeholder={workspace.slug}
              value={confirmSlug}
              onChange={(event) => setConfirmSlug(event.target.value)}
            />
          </label>
          {blocked === 'slug-mismatch' && confirmSlug ? (
            <p className="text-sm text-muted-foreground">
              {t('workspaces.dataEraseSlugRequired', { slug: workspace.slug })}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {actions.immediate ? (
              <Button
                variant="destructive"
                disabled={busy || blocked !== null}
                onClick={() =>
                  eraseNow.mutate({ workspaceId: workspace.id, confirmSlug: confirmSlug.trim() })
                }
              >
                {eraseNow.isPending ? t('workspaces.dataErasing') : t('workspaces.dataEraseNow')}
              </Button>
            ) : null}
            {actions.background ? (
              <Button
                variant="destructive"
                disabled={busy || blocked !== null}
                onClick={() =>
                  eraseQueued.mutate({
                    workspaceId: workspace.id,
                    confirmSlug: confirmSlug.trim(),
                  })
                }
              >
                {eraseQueued.isPending
                  ? t('workspaces.dataQueueing')
                  : t('workspaces.dataEraseQueuedAction')}
              </Button>
            ) : null}
          </div>
        </div>
      )}
      {queued ? (
        <p role="status" className="text-sm text-muted-foreground">
          {queued}
        </p>
      ) : null}
    </section>
  );
}

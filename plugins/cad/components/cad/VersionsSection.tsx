import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { ConflictChooser } from '@dockflow/lib/components/panel-states/ConflictChooser';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { resolveConflictChoice } from '@dockflow/lib/panel-states/resolve-conflict-choice';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { GitBranch, History, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CadDesign } from '../../functions/cad-types';
import { getCadHost } from '../cad-host/get-cad-host';

interface OpenedDesign {
  id: number;
  name: string;
  document: CadDesign;
  updatedAt: string;
}

/**
 * Versioning & branching sidebar section (Fusion parity §1): version
 * history with author/time/comment/milestone, snapshot, read-only
 * preview, restore, annotate, compare (feature/parameter diff),
 * branch, merge with conflict report + per-conflict choice, external
 * reference pins with out-of-date warning, and where-used. Same
 * server procedures agents get via MCP.
 */
export function VersionsSection({
  designId,
  onOpen,
  onNotice,
}: {
  designId: number | null;
  onOpen: (row: OpenedDesign) => void;
  onNotice: (message: string | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const trpc = getCadHost().useCadApi();
  const queryClient = useQueryClient();
  const [comment, setComment] = useState('');
  const [milestone, setMilestone] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [branchSubmitted, setBranchSubmitted] = useState(false);
  const [compareFrom, setCompareFrom] = useState<number | null>(null);
  const [mergeSource, setMergeSource] = useState<number | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, 'ours' | 'theirs'>>({});

  const enabled = designId !== null;
  const list = useQuery({
    ...trpc.cad.versioning.list.queryOptions({ id: designId ?? -1 }),
    enabled,
  });
  const references = useQuery({
    ...trpc.cad.versioning.references.queryOptions({ id: designId ?? -1 }),
    enabled,
  });
  const whereUsed = useQuery({
    ...trpc.cad.versioning.whereUsed.queryOptions({ id: designId ?? -1 }),
    enabled,
  });
  const compare = useQuery({
    ...trpc.cad.versioning.compare.queryOptions({
      id: designId ?? -1,
      fromVersion: compareFrom ?? 1,
    }),
    enabled: enabled && compareFrom !== null,
  });
  const mergePreview = useQuery({
    ...trpc.cad.versioning.mergePreview.queryOptions({
      id: designId ?? -1,
      sourceId: mergeSource ?? -1,
    }),
    enabled: enabled && mergeSource !== null,
  });

  const snapshot = useMutation(trpc.cad.versioning.snapshot.mutationOptions());
  const restore = useMutation(trpc.cad.versioning.restore.mutationOptions());
  const annotate = useMutation(trpc.cad.versioning.annotate.mutationOptions());
  const branch = useMutation(trpc.cad.versioning.branch.mutationOptions());
  const branchErrors = branchSubmitted
    ? collectFormErrors([
        {
          fieldId: 'cad-branch-name',
          label: t('cadVersions.branchName'),
          message: branchName.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const merge = useMutation(trpc.cad.versioning.merge.mutationOptions());
  const pinReference = useMutation(trpc.cad.versioning.pinReference.mutationOptions());
  const updateReferences = useMutation(trpc.cad.versioning.updateReferences.mutationOptions());

  const invalidate = () => {
    fireAndForget(
      'invalidate cad versioning list queries',
      queryClient.invalidateQueries({ queryKey: trpc.cad.versioning.list.queryKey() }),
    );
    fireAndForget(
      'invalidate cad versioning references queries',
      queryClient.invalidateQueries({ queryKey: trpc.cad.versioning.references.queryKey() }),
    );
    fireAndForget(
      'invalidate cad versioning whereUsed queries',
      queryClient.invalidateQueries({ queryKey: trpc.cad.versioning.whereUsed.queryKey() }),
    );
    fireAndForget(
      'invalidate cad list queries',
      queryClient.invalidateQueries({ queryKey: trpc.cad.list.queryKey() }),
    );
    fireAndForget(
      'invalidate cad documents library queries',
      queryClient.invalidateQueries({ queryKey: trpc.cad.documents.library.queryKey() }),
    );
  };
  const act = async (run: () => Promise<unknown>) => {
    onNotice(null);
    try {
      await run();
      invalidate();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : t('cadVersions.failed'));
    }
  };

  if (designId === null) {
    return (
      <div>
        <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <History className="size-3.5" aria-hidden />
          {t('cadVersions.title')}
        </div>
        <p className="text-xs text-muted-foreground">{t('cadVersions.saveFirst')}</p>
      </div>
    );
  }

  const versions = list.data?.versions ?? [];
  const branches = (whereUsed.data?.usedBy ?? []).filter((entry) => entry.via === 'branch');
  const diff = compare.data?.diff;

  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <History className="size-3.5" aria-hidden />
        {t('cadVersions.title')}
        {list.data && (
          <span className="font-normal">
            · {t('cadVersions.branchLabel', { branch: list.data.branch })}
          </span>
        )}
      </div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadVersions.hint')}</p>

      <div className="mb-2 flex gap-1">
        <Input
          aria-label={t('cadVersions.comment')}
          placeholder={t('cadVersions.comment')}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          className="h-7 min-w-0 flex-1 text-xs"
        />
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          <Checkbox checked={milestone} onCheckedChange={(event) => setMilestone(event)} />
          {t('cadVersions.milestone')}
        </label>
        <Button
          type="button"
          size="sm"
          disabled={snapshot.isPending}
          onClick={() =>
            act(async () => {
              await snapshot.mutateAsync({
                id: designId,
                comment: comment || undefined,
                milestone,
              });
              setComment('');
              setMilestone(false);
            })
          }
        >
          {t('cadVersions.snapshot')}
        </Button>
      </div>

      {versions.length === 0 && (
        <p className="mb-2 text-xs text-muted-foreground">{t('cadVersions.empty')}</p>
      )}
      <ul className="mb-2 space-y-1">
        {versions.map((version) => (
          <li key={version.version} className="rounded-md border p-1.5 text-xs">
            <div className="flex items-center gap-1.5">
              <img
                alt=""
                className="h-6 w-8 shrink-0 rounded object-cover"
                src={`data:image/svg+xml;utf8,${encodeURIComponent(version.thumbnailSvg)}`}
              />
              <span className="font-medium">v{version.version}</span>
              {version.milestone && (
                <Star className="size-3.5" aria-label={t('cadVersions.milestone')} />
              )}
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {version.authorName} · {new Date(version.createdAt).toLocaleString(i18n.language)} ·{' '}
                {t(`cadVersions.source.${version.source}`)}
              </span>
            </div>
            {version.comment && <p className="mt-0.5">{version.comment}</p>}
            <div className="mt-1 flex flex-wrap gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  act(async () => {
                    const row = await queryClient.fetchQuery(
                      trpc.cad.versioning.preview.queryOptions({
                        id: designId,
                        version: version.version,
                      }),
                    );
                    onOpen({ ...row, updatedAt: version.createdAt });
                  })
                }
              >
                {t('cadVersions.preview')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  act(async () =>
                    onOpen(await restore.mutateAsync({ id: designId, version: version.version })),
                  )
                }
              >
                {t('cadVersions.restore')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  act(() =>
                    annotate.mutateAsync({
                      id: designId,
                      version: version.version,
                      milestone: !version.milestone,
                    }),
                  )
                }
              >
                {t('cadVersions.toggleMilestone')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-pressed={compareFrom === version.version}
                data-highlight-active={compareFrom === version.version || undefined}
                onClick={() =>
                  setCompareFrom(compareFrom === version.version ? null : version.version)
                }
              >
                {t('cadVersions.compare')}
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {diff && compareFrom !== null && (
        <div className="mb-2 rounded-md border p-2 text-xs" role="status">
          <p className="mb-1 font-medium">
            {t('cadVersions.compareTitle', { version: compareFrom })}
          </p>
          {diff.identical ? (
            <p className="text-muted-foreground">{t('cadVersions.identical')}</p>
          ) : (
            <ul className="space-y-0.5">
              {diff.featuresAdded.map((entry) => (
                <li key={`add-${entry.id}`}>
                  + {entry.name} ({entry.kind})
                </li>
              ))}
              {diff.featuresChanged.map((entry) => (
                <li key={`chg-${entry.id}`}>
                  ~ {entry.name} ({entry.kind})
                </li>
              ))}
              {diff.featuresRemoved.map((entry) => (
                <li key={`del-${entry.id}`}>
                  − {entry.name} ({entry.kind})
                </li>
              ))}
              {diff.parametersChanged.map((entry) => (
                <li key={`param-${entry.name}`}>
                  {entry.name}: {entry.from} → {entry.to}
                </li>
              ))}
              {diff.parametersAdded.map((entry) => (
                <li key={`padd-${entry.name}`}>
                  + {entry.name} = {entry.value}
                </li>
              ))}
              {diff.parametersRemoved.map((entry) => (
                <li key={`pdel-${entry.name}`}>− {entry.name}</li>
              ))}
              {diff.metaChanged.length > 0 && (
                <li className="text-muted-foreground">
                  {t('cadVersions.metaChanged', { fields: diff.metaChanged.join(', ') })}
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <GitBranch className="size-3.5" aria-hidden />
        {t('cadVersions.branches')}
      </div>
      <div className="mb-2 grid gap-1">
        <label htmlFor="cad-branch-name" className="text-xs">
          {t('cadVersions.branchName')}
          <RequiredMark />
        </label>
        <FormErrorSummary errors={branchErrors} />
        <div className="flex gap-1">
          <Input
            id="cad-branch-name"
            placeholder={t('cadVersions.branchName')}
            value={branchName}
            onChange={(event) => setBranchName(event.target.value)}
            className="h-7 min-w-0 flex-1 text-xs"
            aria-required="true"
            aria-invalid={branchErrors.length > 0}
            aria-describedby={branchErrors.length > 0 ? 'cad-branch-name-error' : undefined}
          />
          <Button
            type="button"
            size="sm"
            disabled={branch.isPending}
            onClick={() => {
              if (!branchName.trim()) {
                setBranchSubmitted(true);
                focusFormField('cad-branch-name');
                return;
              }
              setBranchSubmitted(false);
              fireAndForget(
                'create cad version branch',
                act(async () => {
                  onOpen(await branch.mutateAsync({ id: designId, branchName: branchName.trim() }));
                  setBranchName('');
                }),
              );
            }}
          >
            {t('cadVersions.createBranch')}
          </Button>
        </div>
        {branchErrors.length > 0 ? (
          <p id="cad-branch-name-error" className="text-xs text-destructive">
            {branchErrors[0]?.message}
          </p>
        ) : null}
      </div>
      {branches.length > 0 && (
        <div className="mb-2 space-y-1">
          <div className="flex gap-1">
            <ChoiceSelect
              aria-label={t('cadVersions.mergeSource')}
              className="min-w-0 flex-1 rounded-md border bg-transparent px-1 py-1 text-xs"
              value={mergeSource ?? ''}
              onValueChange={(event) => setMergeSource(event ? Number(event) : null)}
            >
              <option value="">{t('cadVersions.mergeSource')}</option>
              {branches.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </ChoiceSelect>
            <Button
              type="button"
              size="sm"
              disabled={mergeSource === null || merge.isPending}
              onClick={() =>
                mergeSource !== null &&
                act(async () => {
                  onOpen(
                    await merge.mutateAsync({ id: designId, sourceId: mergeSource, resolutions }),
                  );
                  setResolutions({});
                })
              }
            >
              {t('cadVersions.merge')}
            </Button>
          </div>
          {mergePreview.data && (
            <div className="rounded-md border p-2 text-xs" role="status">
              <p className="mb-1">
                {t('cadVersions.mergeSummary', {
                  applied: mergePreview.data.applied.length,
                  conflicts: mergePreview.data.conflicts.length,
                })}
              </p>
              <div className="space-y-1">
                {mergePreview.data.conflicts.map((conflict) => (
                  <div
                    key={`${conflict.kind}-${conflict.id}`}
                    className={cn('rounded-md', resolutions[conflict.id] && 'bg-muted/60')}
                  >
                    <ConflictChooser
                      title={`${conflict.kind} ${conflict.id}: ${conflict.detail}`}
                      mineHeading={t('cadVersions.ours')}
                      theirsHeading={t('cadVersions.theirs')}
                      allowKeepBoth={false}
                      onChoose={(choice) =>
                        setResolutions((current) => ({
                          ...current,
                          [conflict.id]: resolveConflictChoice(
                            'ours' as const,
                            'theirs' as const,
                            choice,
                          ).current,
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {(references.data?.references.length ?? 0) > 0 && (
        <div className="mb-2">
          <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>{t('cadVersions.references')}</span>
            {(references.data?.outOfDateCount ?? 0) > 0 && (
              <span role="alert">
                {t('cadVersions.outOfDate', { count: references.data?.outOfDateCount })}
              </span>
            )}
          </div>
          <ul className="space-y-1 text-xs">
            {references.data?.references.map((reference) => (
              <li key={reference.definitionId} className="flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate">
                  {reference.definitionName} → {reference.designName}
                  {reference.pinnedVersion !== null
                    ? ` @ v${reference.pinnedVersion}`
                    : ` (${t('cadVersions.unpinned')})`}
                  {reference.latestVersion !== null &&
                    ` · ${t('cadVersions.latest', { version: reference.latestVersion })}`}
                </span>
                {reference.latestVersion !== null &&
                  reference.pinnedVersion !== reference.latestVersion && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        act(() =>
                          pinReference.mutateAsync({
                            id: designId,
                            definitionId: reference.definitionId,
                            version: reference.latestVersion,
                          }),
                        )
                      }
                    >
                      {t('cadVersions.pinLatest')}
                    </Button>
                  )}
                {reference.pinnedVersion !== null && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      act(() =>
                        pinReference.mutateAsync({
                          id: designId,
                          definitionId: reference.definitionId,
                          version: null,
                        }),
                      )
                    }
                  >
                    {t('cadVersions.unpin')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => act(() => updateReferences.mutateAsync({ id: designId }))}
          >
            {t('cadVersions.updateAll')}
          </Button>
        </div>
      )}

      {(whereUsed.data?.usedBy.length ?? 0) > 0 && (
        <div className="text-xs">
          <div className="mb-1 font-medium text-muted-foreground">{t('cadVersions.whereUsed')}</div>
          <ul className="space-y-0.5">
            {whereUsed.data?.usedBy.map((entry) => (
              <li key={entry.id}>
                {entry.name} · {t(`cadVersions.via.${entry.via}`)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

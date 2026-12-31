import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { FolderOpen, Pin, PinOff, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CadDesign, CadDocumentMeta } from '../../functions/cad-types';
import { CAD_TEMPLATES, normalizeCadDocumentMeta } from '../../functions/documents';
import { getCadHost } from '../cad-host/get-cad-host';

/**
 * Stable React identities for editable rows whose data model carries no
 * id (the value round-trips through a serialized string / parent state).
 * Ids are kept in step with add/remove/move by the handlers below, and
 * length-adjusted during render when the list changes externally, so a
 * row's inputs keep focus and state while its content is edited.
 */
function useStableRowIds(count: number) {
  const [ids, setIds] = useState<string[]>(() =>
    Array.from({ length: count }, () => crypto.randomUUID()),
  );
  if (ids.length !== count) {
    setIds(
      ids.length < count
        ? [...ids, ...Array.from({ length: count - ids.length }, () => crypto.randomUUID())]
        : ids.slice(0, count),
    );
  }
  return [ids, setIds] as const;
}

interface OpenedDesign {
  id: number;
  name: string;
  document: CadDesign;
  updatedAt: string;
}

/**
 * Documents & projects sidebar section (Fusion parity §1): templates,
 * searchable library with pinned/recent/project/folder/trash, design
 * properties + custom properties, document settings, autosave and the
 * crash-recovery offer. Same server procedures agents get via MCP.
 */
export function DocumentsSection({
  design,
  designId,
  onOpen,
  onChange,
  onNotice,
}: {
  design: CadDesign;
  designId: number | null;
  onOpen: (row: OpenedDesign) => void;
  onChange: (design: CadDesign) => void;
  onNotice: (message: string | null) => void;
}) {
  const { t } = useTranslation();
  const trpc = getCadHost().useCadApi();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [templateId, setTemplateId] = useState(CAD_TEMPLATES[0].id);
  const meta = normalizeCadDocumentMeta(design.documentMeta);
  const [propertyIds, setPropertyIds] = useStableRowIds(meta.customProperties.length);
  const library = useQuery(
    trpc.cad.documents.library.queryOptions({
      search: search || undefined,
      includeTrashed: true,
      includeArchived: true,
    }),
  );
  const recovery = useQuery({
    ...trpc.cad.documents.recoveryStatus.queryOptions({ id: designId ?? -1 }),
    enabled: designId !== null,
  });
  const invalidate = () => {
    fireAndForget(
      'invalidate cad documents library queries',
      queryClient.invalidateQueries({ queryKey: trpc.cad.documents.library.queryKey() }),
    );
    fireAndForget(
      'invalidate cad list queries',
      queryClient.invalidateQueries({ queryKey: trpc.cad.list.queryKey() }),
    );
  };
  const fail = (error: unknown) =>
    onNotice(error instanceof Error ? error.message : t('cadDocs.failed'));
  const create = useMutation(trpc.cad.documents.createFromTemplate.mutationOptions());
  const open = useMutation(trpc.cad.documents.open.mutationOptions());
  const setPinned = useMutation(trpc.cad.documents.setPinned.mutationOptions());
  const trash = useMutation(trpc.cad.documents.trash.mutationOptions());
  const restore = useMutation(trpc.cad.documents.restore.mutationOptions());
  const purge = useMutation(trpc.cad.documents.purge.mutationOptions());
  const saveCopy = useMutation(trpc.cad.documents.saveCopy.mutationOptions());
  const clearRecent = useMutation(trpc.cad.documents.clearRecent.mutationOptions());
  const removeRecent = useMutation(trpc.cad.documents.removeFromRecent.mutationOptions());
  const updateMeta = useMutation(trpc.cad.documents.updateMeta.mutationOptions());
  const recoveryRestore = useMutation(trpc.cad.documents.recoveryRestore.mutationOptions());
  const recoveryDiscard = useMutation(trpc.cad.documents.recoveryDiscard.mutationOptions());

  const act = async (run: () => Promise<unknown>) => {
    onNotice(null);
    try {
      await run();
      invalidate();
    } catch (error) {
      fail(error);
    }
  };
  const openDesign = (id: number) =>
    act(async () => {
      const row = await open.mutateAsync({ id });
      onOpen(row);
    });
  const patchMeta = (patch: Partial<CadDocumentMeta>) =>
    onChange({ ...design, documentMeta: { ...meta, ...patch } });

  const designs = library.data?.designs ?? [];
  const live = designs.filter((entry) => !entry.meta.trashedAt);
  const trashed = designs.filter((entry) => entry.meta.trashedAt);

  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <FolderOpen className="size-3.5" aria-hidden />
        {t('cadDocs.title')}
      </div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadDocs.hint')}</p>

      {recovery.data?.offer && designId !== null && (
        <div className="mb-2 rounded-md border p-2 text-xs" role="alert">
          <p className="mb-1">{t('cadDocs.recoveryOffer')}</p>
          <div className="flex gap-1">
            <Button
              type="button"
              size="sm"
              onClick={() =>
                act(async () => {
                  onOpen(await recoveryRestore.mutateAsync({ id: designId }));
                  fireAndForget('refresh cad recovery status', recovery.refetch());
                })
              }
            >
              {t('cadDocs.recoveryRestore')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                act(async () => {
                  await recoveryDiscard.mutateAsync({ id: designId });
                  fireAndForget('refresh cad recovery status', recovery.refetch());
                })
              }
            >
              {t('cadDocs.recoveryDiscard')}
            </Button>
          </div>
        </div>
      )}

      <label className="mb-1 block text-xs text-muted-foreground" htmlFor="cad-doc-template">
        {t('cadDocs.template')}
      </label>
      <div className="mb-2 flex gap-1">
        <ChoiceSelect
          id="cad-doc-template"
          className="min-w-0 flex-1 rounded-md border bg-transparent px-1 py-1 text-xs"
          value={templateId}
          onValueChange={(event) => setTemplateId(event)}
        >
          {CAD_TEMPLATES.map((template) => (
            <option key={template.id} value={template.id}>
              {template.name}
            </option>
          ))}
        </ChoiceSelect>
        <Button
          type="button"
          size="sm"
          onClick={() =>
            act(async () => {
              const template = CAD_TEMPLATES.find((entry) => entry.id === templateId);
              onOpen(
                await create.mutateAsync({
                  templateId,
                  name: template?.name ?? 'Untitled design',
                }),
              );
            })
          }
        >
          {t('cadDocs.create')}
        </Button>
      </div>

      <Input
        aria-label={t('cadDocs.search')}
        placeholder={t('cadDocs.search')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className="mb-2 h-7 text-xs"
      />

      <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
        <span>{t('cadDocs.recent')}</span>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="hover:text-foreground"
          onClick={() => act(() => clearRecent.mutateAsync())}
        >
          {t('cadDocs.clearRecent')}
        </Button>
      </div>
      <ul className="mb-2 space-y-1">
        {(library.data?.recent ?? []).map((entry) => (
          <li key={entry.id} className="flex items-center gap-1">
            <img
              alt=""
              className="h-6 w-8 shrink-0 rounded object-cover"
              src={`data:image/svg+xml;utf8,${encodeURIComponent(entry.thumbnailSvg)}`}
            />
            <Button
              variant="secondary"
              size="sm"
              type="button"
              aria-current={entry.id === designId || undefined}
              data-highlight-active={entry.id === designId || undefined}
              className={cn(
                'min-w-0 flex-1 truncate rounded-md px-1 py-0.5 text-start text-xs hover:bg-muted',
                entry.id === designId && 'font-medium',
              )}
              onClick={() => openDesign(entry.id)}
            >
              {entry.name}
              {entry.meta.project ? ` · ${entry.meta.project}` : ''}
              {entry.meta.readOnly ? ` · ${t('cadDocs.readOnly')}` : ''}
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={entry.meta.pinned ? t('cadDocs.unpin') : t('cadDocs.pin')}
              onClick={() =>
                act(() => setPinned.mutateAsync({ id: entry.id, pinned: !entry.meta.pinned }))
              }
            >
              {entry.meta.pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={t('cadDocs.removeRecent')}
              onClick={() => act(() => removeRecent.mutateAsync({ id: entry.id }))}
            >
              <RotateCcw className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={t('cadDocs.moveTrash')}
              onClick={() => act(() => trash.mutateAsync({ id: entry.id }))}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </li>
        ))}
      </ul>

      <div className="mb-1 text-xs font-medium text-muted-foreground">{t('cadDocs.library')}</div>
      <ul className="mb-2 space-y-0.5 text-xs">
        {live.map((entry) => (
          <li key={entry.id} className="flex items-center gap-1">
            <Button
              variant="plain"
              size="none"
              type="button"
              className="min-w-0 flex-1 truncate text-start hover:underline"
              onClick={() => openDesign(entry.id)}
            >
              {[entry.meta.project, entry.meta.folder, entry.name].filter(Boolean).join(' / ')}
              {entry.meta.partNumber ? ` (${entry.meta.partNumber})` : ''}
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="text-muted-foreground hover:text-foreground"
              onClick={() =>
                act(async () => {
                  onOpen(await saveCopy.mutateAsync({ id: entry.id }));
                })
              }
            >
              {t('cadDocs.copy')}
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="text-muted-foreground hover:text-foreground"
              onClick={() =>
                act(async () => {
                  onOpen(await saveCopy.mutateAsync({ id: entry.id, readOnly: true }));
                })
              }
            >
              {t('cadDocs.readOnlyCopy')}
            </Button>
          </li>
        ))}
      </ul>

      {trashed.length > 0 && (
        <>
          <div className="mb-1 text-xs font-medium text-muted-foreground">{t('cadDocs.trash')}</div>
          <ul className="mb-2 space-y-0.5 text-xs">
            {trashed.map((entry) => (
              <li key={entry.id} className="flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="hover:underline"
                  onClick={() => act(() => restore.mutateAsync({ id: entry.id }))}
                >
                  {t('cadDocs.restore')}
                </Button>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="hover:underline"
                  onClick={() => act(() => purge.mutateAsync({ id: entry.id }))}
                >
                  {t('cadDocs.purge')}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="space-y-1 text-xs">
        {meta.directModelling && <p className="text-muted-foreground">{t('cadDocs.direct')}</p>}
        <div>
          {t('cadDocs.partNumber')}
          <Input
            aria-label={t('cadDocs.partNumber')}
            className="h-7 text-xs"
            value={meta.partNumber}
            onChange={(event) => patchMeta({ partNumber: event.target.value })}
          />
        </div>
        <div>
          {t('cadDocs.description')}
          <Input
            aria-label={t('cadDocs.description')}
            className="h-7 text-xs"
            value={meta.description}
            onChange={(event) => patchMeta({ description: event.target.value })}
          />
        </div>
        <div className="flex gap-1">
          <div className="min-w-0 flex-1">
            {t('cadDocs.project')}
            <Input
              aria-label={t('cadDocs.project')}
              className="h-7 text-xs"
              value={meta.project}
              onChange={(event) => patchMeta({ project: event.target.value })}
            />
          </div>
          <div className="min-w-0 flex-1">
            {t('cadDocs.folder')}
            <Input
              aria-label={t('cadDocs.folder')}
              className="h-7 text-xs"
              value={meta.folder}
              onChange={(event) => patchMeta({ folder: event.target.value })}
            />
          </div>
        </div>
        <div className="flex gap-1">
          <div className="min-w-0 flex-1">
            {t('cadDocs.displayUnit')}
            <ChoiceSelect
              aria-label={t('cadDocs.displayUnit')}
              className="w-full rounded-md border bg-transparent px-1 py-1"
              value={meta.settings.displayUnit}
              onValueChange={(event) =>
                patchMeta({
                  settings: {
                    ...meta.settings,
                    displayUnit: event as CadDocumentMeta['settings']['displayUnit'],
                  },
                })
              }
            >
              {['mm', 'cm', 'm', 'in', 'ft'].map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </ChoiceSelect>
          </div>
          <div className="min-w-0 flex-1">
            {t('cadDocs.orientation')}
            <ChoiceSelect
              aria-label={t('cadDocs.orientation')}
              className="w-full rounded-md border bg-transparent px-1 py-1"
              value={meta.settings.orientation}
              onValueChange={(event) =>
                patchMeta({
                  settings: {
                    ...meta.settings,
                    orientation: event as 'z-up' | 'y-up',
                  },
                })
              }
            >
              <option value="z-up">Z-up</option>
              <option value="y-up">Y-up</option>
            </ChoiceSelect>
          </div>
          <div className="min-w-0 flex-1">
            {t('cadDocs.standard')}
            <ChoiceSelect
              aria-label={t('cadDocs.standard')}
              className="w-full rounded-md border bg-transparent px-1 py-1"
              value={meta.settings.standard}
              onValueChange={(event) =>
                patchMeta({
                  settings: { ...meta.settings, standard: event as 'iso' | 'asme' },
                })
              }
            >
              <option value="iso">ISO</option>
              <option value="asme">ASME</option>
            </ChoiceSelect>
          </div>
        </div>
        <label className="flex items-center gap-1">
          <Checkbox
            checked={meta.settings.fractionalInches}
            onCheckedChange={(event) =>
              patchMeta({ settings: { ...meta.settings, fractionalInches: event } })
            }
          />
          {t('cadDocs.fractional')}
        </label>
        <label className="flex items-center gap-1">
          <Checkbox
            checked={meta.autosave.enabled}
            onCheckedChange={(event) =>
              patchMeta({ autosave: { ...meta.autosave, enabled: event } })
            }
          />
          {t('cadDocs.autosave')}
        </label>
        <div>
          {t('cadDocs.autosaveInterval')}
          <NumericInput
            id="cad-docs-autosave-interval"
            aria-label={t('cadDocs.autosaveInterval')}
            className="h-7 text-xs"
            min={1}
            max={120}
            step={1}
            unit="min"
            value={meta.autosave.intervalMinutes}
            onChange={(intervalMinutes) =>
              patchMeta({ autosave: { ...meta.autosave, intervalMinutes } })
            }
          />
        </div>
        <div className="font-medium text-muted-foreground">{t('cadDocs.customProperties')}</div>
        {meta.customProperties.map((property, index) => (
          <div key={propertyIds[index]} className="flex gap-1">
            <Input
              aria-label="name"
              className="h-7 min-w-0 flex-1 text-xs"
              value={property.name}
              onChange={(event) =>
                patchMeta({
                  customProperties: meta.customProperties.map((entry, i) =>
                    i === index ? { ...entry, name: event.target.value } : entry,
                  ),
                })
              }
            />
            <ChoiceSelect
              aria-label="kind"
              className="rounded-md border bg-transparent px-1 py-1"
              value={property.kind}
              onValueChange={(event) =>
                patchMeta({
                  customProperties: meta.customProperties.map((entry, i) =>
                    i === index ? { ...entry, kind: event as typeof entry.kind } : entry,
                  ),
                })
              }
            >
              {['text', 'number', 'date', 'yes-no'].map((kind) => (
                <option key={kind} value={kind}>
                  {kind}
                </option>
              ))}
            </ChoiceSelect>
            <Input
              aria-label="value"
              className="h-7 min-w-0 flex-1 text-xs"
              value={property.value}
              onChange={(event) =>
                patchMeta({
                  customProperties: meta.customProperties.map((entry, i) =>
                    i === index ? { ...entry, value: event.target.value } : entry,
                  ),
                })
              }
            />
          </div>
        ))}
        <div className="flex gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setPropertyIds([...propertyIds, crypto.randomUUID()]);
              patchMeta({
                customProperties: [
                  ...meta.customProperties,
                  { name: `property-${meta.customProperties.length + 1}`, kind: 'text', value: '' },
                ],
              });
            }}
          >
            {t('cadDocs.addProperty')}
          </Button>
          {designId !== null && (
            <Button
              type="button"
              size="sm"
              onClick={() => act(() => updateMeta.mutateAsync({ id: designId, meta }))}
            >
              {t('cadDocs.saveProperties')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

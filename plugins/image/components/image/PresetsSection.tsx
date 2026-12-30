import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PresetContentType, ThumbnailSize } from '../../functions/image-presets';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';
import type {
  PresetContentType,
  ThumbnailSize,
} from '@dockflow/plugin-image/functions/image-presets';
import { FormErrorSummary, focusFormField, RequiredMark } from '@/components/FormErrorSummary';
import { Button } from '@/components/ui/button';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = ImageOutputs['get'];
const labelCls = 'text-caption opacity-70';
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

const TYPES: PresetContentType[] = [
  'brushes',
  'swatches',
  'gradients',
  'patterns',
  'styles',
  'shapes',
  'tools',
  'actions',
  'workspaces',
  'contours',
  'colour-lookup',
  'camera-raw',
  'skies',
  'artboards',
  'new-documents',
];

/** Slice 17 panel section: presets & content libraries (§32) —
 * built-in sets for every preset type with thumbnails at four sizes,
 * cross-type search, user presets in groups/folders with drag
 * reorder, load/append/replace/reset, export/import preset files,
 * procedural sample images that open as real documents, and in-app
 * tutorials. User state mirrors to localStorage; the server copy is
 * per account. Everything via image.* (auto-MCP). */
export function PresetsSection({ doc, onDone }: { doc: Doc; onDone: () => void }) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const trpc = getImageHost().useImageApi();
  const queryClient = useQueryClient();
  const [type, setType] = useState<PresetContentType>('brushes');
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupSubmitted, setGroupSubmitted] = useState(false);
  const groupErrors = groupSubmitted
    ? collectFormErrors([
        {
          fieldId: 'image-preset-group-name',
          label: 'Group name',
          message: groupName.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const [dragId, setDragId] = useState<string | null>(null);
  const catalogue = useQuery(
    trpc.image.presetCatalogue.queryOptions(query ? { query, type } : { type }),
  );
  const content = useQuery(trpc.image.presetContentState.queryOptions());
  const samples = useQuery(trpc.image.sampleContent.queryOptions());
  const state = content.data?.state;
  const userItems = (state?.items ?? []).filter((i) => i.type === type);
  const groups = state?.groups[type] ?? [];

  useEffect(() => {
    if (state) {
      // Mirror is best-effort; the server copy stays authoritative.
      writeScopedMirror('dockflow-image-presets-v1', JSON.stringify(state));
    }
  }, [state]);

  const refresh = () => {
    fireAndForget('refresh image preset content', content.refetch());
    fireAndForget('refresh image preset catalogue', catalogue.refetch());
  };
  const op = useMutation(
    trpc.image.presetContentOp.mutationOptions({
      onSuccess: () => {
        setNote('Preset library updated');
        refresh();
      },
      onError: (e) => setNote(e.message),
    }),
  );
  const submitGroup = () => {
    setGroupSubmitted(true);
    if (!groupName.trim()) {
      focusFormField('image-preset-group-name');
      return;
    }
    op.mutate({ action: 'create-group', type, group: groupName.trim() });
    setGroupName('');
    setGroupSubmitted(false);
  };
  const openSample = useMutation(
    trpc.image.openSample.mutationOptions({
      onSuccess: (created) => {
        setNote(`Opened sample “${created.name}” as a new document`);
        onDone();
      },
      onError: (e) => setNote(e.message),
    }),
  );
  const importFile = useMutation(
    trpc.image.importPresetFile.mutationOptions({
      onSuccess: (r) => {
        setNote(
          `Imported ${r.added} presets${r.renamed.length ? ` (renamed: ${r.renamed.join(', ')})` : ''}`,
        );
        refresh();
      },
      onError: (e) => setNote(e.message),
    }),
  );

  const downloadExport = async () => {
    try {
      const result = await queryClient.fetchQuery(
        trpc.image.exportPresetFile.queryOptions({ type }),
      );
      const url = URL.createObjectURL(new Blob([result.content], { type: result.mime }));
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      a.click();
      URL.revokeObjectURL(url);
      setNote(`Exported ${result.count} ${type} presets to ${result.filename}`);
    } catch (e) {
      setNote((e as Error).message);
    }
  };

  const showApplyPlan = async (id: string) => {
    try {
      const plan = await queryClient.fetchQuery(trpc.image.presetApplyPlan.queryOptions({ id }));
      setNote(plan.summary);
    } catch (e) {
      setNote((e as Error).message);
    }
  };

  return (
    <details>
      <summary className="cursor-pointer font-medium">Presets &amp; content libraries</summary>
      <div className="mt-1 flex flex-col gap-2">
        <div className={rowCls}>
          <span className={labelCls}>
            {catalogue.data
              ? `${catalogue.data.summary.totalItems} built-in presets in ${catalogue.data.summary.totalSets} sets · ${state?.items.length ?? 0} yours · document ${doc.width}×${doc.height}`
              : 'Loading preset catalogue…'}
          </span>
        </div>
        <div className={rowCls}>
          <select
            className={inputCls}
            value={type}
            onChange={(e) => setType(e.target.value as PresetContentType)}
            aria-label="Preset type"
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <input
            className={inputCls}
            placeholder="Search presets (all types in this view)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search presets"
          />
          <select
            className={inputCls}
            value={state?.thumbnailSize ?? 'medium'}
            onChange={(e) =>
              op.mutate({ action: 'set-thumbnail-size', size: e.target.value as ThumbnailSize })
            }
            aria-label="Thumbnail size"
          >
            {(['small', 'medium', 'large', 'list'] as ThumbnailSize[]).map((s) => (
              <option key={s} value={s}>
                {s} thumbnails
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1">
          {(catalogue.data?.matches ?? []).slice(0, 60).map((hit) => (
            <Button
              variant="plain"
              size="none"
              key={`${hit.source}:${hit.id}`}
              type="button"
              className="flex flex-col items-center gap-0.5 rounded border p-1 text-mini"
              style={{ width: hit.thumbnail.width + 16 }}
              onClick={() => void showApplyPlan(hit.id)}
            >
              {hit.thumbnail.kind === 'svg' && hit.thumbnail.svgPath ? (
                <svg
                  width={hit.thumbnail.width}
                  height={hit.thumbnail.height}
                  viewBox="0 0 100 100"
                  aria-hidden
                >
                  <path d={hit.thumbnail.svgPath} fill="currentColor" />
                </svg>
              ) : (
                <span
                  style={{
                    width: hit.thumbnail.width,
                    height: hit.thumbnail.height,
                    background: hit.thumbnail.css ?? 'transparent',
                  }}
                  className="rounded-sm border"
                />
              )}
              <span className="w-full truncate text-center">{hit.name}</span>
              <span className="opacity-60">{hit.source}</span>
            </Button>
          ))}
        </div>

        <div className={rowCls}>
          <span className={labelCls}>Built-in sets:</span>
          {(catalogue.data?.sets ?? []).map((s) => (
            <span key={s.id} className="flex items-center gap-1">
              {s.name} ({s.count})
              <Button
                size="sm"
                variant="outline"
                onClick={() => op.mutate({ action: 'load-set', setId: s.id, mode: 'append' })}
              >
                Append
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => op.mutate({ action: 'load-set', setId: s.id, mode: 'replace' })}
              >
                Replace
              </Button>
            </span>
          ))}
          <Button
            size="sm"
            variant="outline"
            onClick={() => op.mutate({ action: 'reset-type', type })}
          >
            Reset {type}
          </Button>
        </div>

        <div className="flex flex-col gap-1">
          <FormErrorSummary errors={groupErrors} />
          <div className={rowCls}>
            <label htmlFor="image-preset-group-name" className={labelCls}>
              Group name
              <RequiredMark />
            </label>
            <input
              id="image-preset-group-name"
              className={inputCls}
              placeholder="New group / folder"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              aria-required
              aria-invalid={groupErrors.length > 0 || undefined}
              aria-describedby={
                groupErrors.length > 0 ? 'image-preset-group-name-error' : undefined
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitGroup();
              }}
            />
            <Button size="sm" variant="outline" onClick={submitGroup}>
              Create group
            </Button>
          </div>
          {groupErrors[0] ? (
            <p id="image-preset-group-name-error" className="text-xs text-destructive">
              {groupErrors[0].message}
            </p>
          ) : null}
        </div>
        <div className={rowCls}>
          {groups.map((g) => (
            <span key={g} className="flex items-center gap-1">
              {g}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => op.mutate({ action: 'delete-group', type, group: g })}
              >
                Delete group
              </Button>
            </span>
          ))}
        </div>

        <div className="flex flex-col gap-0.5">
          <span className={labelCls}>Your {type} presets (drag to reorder):</span>
          {userItems.length === 0 && (
            <span className={labelCls}>
              None yet — append a built-in set or import a preset file.
            </span>
          )}
          <ul className="flex flex-col gap-0.5">
            {userItems.map((preset, index) => (
              <li
                key={preset.id}
                className={rowCls}
                draggable
                onDragStart={() => setDragId(preset.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragId && dragId !== preset.id)
                    op.mutate({ action: 'move', id: dragId, index });
                  setDragId(null);
                }}
              >
                <span>
                  {preset.name} <span className="opacity-60">({preset.group})</span>
                </span>
                <select
                  className={inputCls}
                  value={preset.group}
                  aria-label={`Group for ${preset.name}`}
                  onChange={(e) =>
                    op.mutate({ action: 'move', id: preset.id, group: e.target.value })
                  }
                >
                  <option value="Ungrouped">Ungrouped</option>
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => op.mutate({ action: 'duplicate', id: preset.id })}
                >
                  Duplicate
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => op.mutate({ action: 'delete', id: preset.id })}
                >
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        </div>

        <div className={rowCls}>
          <Button size="sm" variant="outline" onClick={() => void downloadExport()}>
            Export {type} preset file
          </Button>
          <label className="text-xs">
            Import preset file{' '}
            <input
              type="file"
              accept=".json,application/json"
              aria-label="Import preset file"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) importFile.mutate({ content: await file.text(), mode: 'append' });
              }}
            />
          </label>
        </div>

        <div className="flex flex-col gap-1">
          <span className={labelCls}>Sample images (procedural, open as documents):</span>
          <div className={rowCls}>
            {(samples.data?.samples ?? []).map((sample) => (
              <Button
                key={sample.id}
                size="sm"
                variant="outline"
                onClick={() => openSample.mutate({ sampleId: sample.id })}
              >
                {sample.name} {sample.width}×{sample.height}
              </Button>
            ))}
          </div>
          <span className={labelCls}>Tutorials (in-app; tutorial files are not bundled):</span>
          {(samples.data?.tutorials ?? []).map((tutorial) => (
            <div key={tutorial.id} className="text-xs">
              <span className="font-medium">{tutorial.title}</span>{' '}
              <span className="opacity-60">({tutorial.level})</span>
              <ol className="ms-4 list-decimal opacity-80">
                {tutorial.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        {note && <div className="text-xs opacity-80">{note}</div>}
      </div>
    </details>
  );
}

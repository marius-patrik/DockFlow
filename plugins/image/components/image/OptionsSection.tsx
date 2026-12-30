import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import type {
  ToolOptionField,
  ToolOptionsState,
  ToolOptionValues,
} from '../../functions/image-options';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';
} from '@dockflow/plugin-image/functions/image-options';
import { ColorPicker } from '@/components/ColorPicker';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = ImageOutputs['get'];
const labelCls = 'text-caption opacity-70';
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 16 panel section: options bar & dialogs (§30/§31) — every
 * tool's options rendered generically from the catalogue (toggle/
 * select/number/text/colour), persisted per tool across documents,
 * reset tool/all; behaviour readouts (crop rect, zoom scale); the
 * dialog/workspace catalogue with honest status, Image Size live
 * estimate, Preset Manager, and missing-resource batch resolution.
 * Everything server-side via image.* (auto-MCP). */
export function OptionsSection({ doc }: { doc: Doc }) {
  const trpc = getImageHost().useTrpc();
  const trpc = getImageHost().useImageApi();
  const catalogue = useQuery(trpc.image.toolOptionsCatalogue.queryOptions({}));
  const saved = useQuery(trpc.image.toolOptionsState.queryOptions());
  const uid = useId();
  const [tool, setTool] = useState('Brush');
  const [state, setState] = useState<ToolOptionsState | null>(null);
  const [dialogQuery, setDialogQuery] = useState('');
  const [note, setNote] = useState('');
  const [presetType, setPresetType] = useState<
    'brushes' | 'swatches' | 'gradients' | 'styles' | 'patterns' | 'contours' | 'tools' | 'shapes'
  >('brushes');
  const [presetName, setPresetName] = useState('');
  const dialogs = useQuery(
    trpc.image.dialogCatalogue.queryOptions(dialogQuery ? { query: dialogQuery } : {}),
  );
  const estimate = useQuery(
    trpc.image.imageSizeEstimate.queryOptions({
      width: doc.width,
      height: doc.height,
      layers: doc.layers.length,
    }),
  );
  const presets = useQuery(trpc.image.presetLibrary.queryOptions());
  const behaviour = useQuery(
    trpc.image.toolBehaviour.queryOptions({
      canvas: { width: doc.width, height: doc.height },
      cropPreset: String(state?.Crop?.ratioPreset ?? 'unconstrained'),
      zoomMode: String(state?.Zoom?.zoom ?? 'fit'),
      viewport: { width: 800, height: 600 },
    }),
  );

  useEffect(() => {
    if (saved.data && !state) setState(saved.data.state as ToolOptionsState);
  }, [saved.data, state]);

  const save = useMutation(
    trpc.image.saveToolOptions.mutationOptions({
      onSuccess: (r) => {
        setState(r.state as ToolOptionsState);
        setNote(`Options saved (${Object.keys(r.persisted).length} tools changed from defaults)`);
      },
    }),
  );
  const reset = useMutation(
    trpc.image.resetToolOptions.mutationOptions({
      onSuccess: (r) => {
        setState(r.state as ToolOptionsState);
        setNote('Options reset to defaults');
      },
    }),
  );
  const presetOp = useMutation(
    trpc.image.presetManager.mutationOptions({
      onSuccess: () => {
        setNote('Preset library updated');
        fireAndForget('refresh image tool presets', presets.refetch());
      },
      onError: (e) => setNote(e.message),
    }),
  );

  const def = catalogue.data?.tools.find((d) => d.tool === tool);
  const values: ToolOptionValues = state?.[tool] ?? {};

  const setValue = (field: ToolOptionField, value: boolean | number | string) => {
    if (!state) return;
    const next = { ...state, [tool]: { ...state[tool], [field.key]: value } };
    setState(next);
    save.mutate({ state: next });
  };

  return (
    <details>
      <summary className="cursor-pointer font-medium">Options bar &amp; dialogs</summary>
      <div className="mt-1 flex flex-col gap-2">
        <div className={rowCls}>
          <span className={labelCls}>Tool</span>
          <select
            className={inputCls}
            value={tool}
            onChange={(e) => setTool(e.target.value)}
            aria-label="Tool"
          >
            {(catalogue.data?.tools ?? []).map((d) => (
              <option key={d.tool} value={d.tool}>
                {d.group} · {d.tool}
              </option>
            ))}
          </select>
          <Button size="sm" variant="outline" onClick={() => reset.mutate({ tool })}>
            Reset tool
          </Button>
          <Button size="sm" variant="outline" onClick={() => reset.mutate({})}>
            Reset all tools
          </Button>
        </div>
        {def?.status && <div className={labelCls}>{def.status}</div>}
        <div className="flex flex-col gap-1">
          {(def?.fields ?? []).map((field) => (
            <div key={field.key} className={rowCls}>
              <span className={`${labelCls} w-40`}>{field.label}</span>
              {field.kind === 'toggle' && (
                <input
                  aria-label={field.label}
                  type="checkbox"
                  checked={values[field.key] === true}
                  onChange={(e) => setValue(field, e.target.checked)}
                />
              )}
              {field.kind === 'select' && (
                <select
                  aria-label={field.label}
                  className={inputCls}
                  value={String(values[field.key] ?? field.default)}
                  onChange={(e) => setValue(field, e.target.value)}
                >
                  {(field.options ?? []).map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              )}
              {field.kind === 'number' && (
                <>
                  <NumericInput
                    id={`${uid}-${field.key}`}
                    aria-label={field.label}
                    className={`${inputCls} w-20`}
                    min={field.min}
                    max={field.max}
                    step={field.step ?? 1}
                    value={Number(values[field.key] ?? field.default)}
                    onChange={(value) => setValue(field, value)}
                  />
                  {field.unit && <span className={labelCls}>{field.unit}</span>}
                </>
              )}
              {field.kind === 'text' && (
                <input
                  aria-label={field.label}
                  className={inputCls}
                  value={String(values[field.key] ?? field.default)}
                  onChange={(e) => setValue(field, e.target.value)}
                />
              )}
              {field.kind === 'colour' && (
                <ColorPicker
                  compact
                  value={String(values[field.key] ?? field.default)}
                  label={field.label}
                  onChange={(value) => setValue(field, value)}
                />
              )}
            </div>
          ))}
          {def && def.fields.length === 0 && (
            <div className={labelCls}>No options for this tool.</div>
          )}
        </div>
        <div className={labelCls}>
          Crop rect {behaviour.data?.cropRect ? JSON.stringify(behaviour.data.cropRect) : '—'} ·
          zoom scale {behaviour.data?.zoomScale?.toFixed(3) ?? '—'} · image size estimate{' '}
          {estimate.data
            ? `${estimate.data.megapixels} MP, ${(estimate.data.uncompressedBytes / 1e6).toFixed(1)} MB raw, ~${(estimate.data.estimatedPsdBytes / 1e6).toFixed(1)} MB PSD`
            : '—'}
        </div>
        <div className={rowCls}>
          <span className={labelCls}>
            Dialogs &amp; workspaces ({dialogs.data?.available ?? 0}/{dialogs.data?.total ?? 0}{' '}
            available)
          </span>
          <input
            className={inputCls}
            placeholder="Search dialogs…"
            value={dialogQuery}
            onChange={(e) => setDialogQuery(e.target.value)}
            aria-label="Search dialogs"
          />
        </div>
        <div className="max-h-40 overflow-auto text-xs">
          {(dialogs.data?.dialogs ?? []).map((d) => (
            <div key={d.id} className={rowCls}>
              <span>{d.label}</span>
              <span className={labelCls}>
                {d.kind} · preview {d.preview} · {d.fields.length} fields
                {d.available ? '' : ` · status: ${d.status ?? 'unavailable'}`}
              </span>
            </div>
          ))}
        </div>
        <div className={rowCls}>
          <span className={labelCls}>Preset Manager</span>
          <select
            className={inputCls}
            value={presetType}
            onChange={(e) => setPresetType(e.target.value as typeof presetType)}
            aria-label="Preset type"
          >
            {(presets.data?.types ?? []).map((t) => (
              <option key={t} value={t}>
                {t} ({presets.data?.library[t as keyof typeof presets.data.library]?.length ?? 0})
              </option>
            ))}
          </select>
          <input
            className={inputCls}
            placeholder="Preset name"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            aria-label="Preset name"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!presetName}
            onClick={() =>
              presetOp.mutate({
                type: presetType,
                action: 'append',
                items: [{ name: presetName, data: { tool, options: values } }],
              })
            }
          >
            Save current as preset
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!presetName}
            onClick={() =>
              presetOp.mutate({ type: presetType, action: 'delete', name: presetName })
            }
          >
            Delete
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => presetOp.mutate({ type: presetType, action: 'reset' })}
          >
            Reset type
          </Button>
        </div>
        <div className="max-h-24 overflow-auto text-xs">
          {(presets.data?.library[presetType] ?? []).map((p) => (
            <div key={p.name}>{p.name}</div>
          ))}
        </div>
        {note && <div className={labelCls}>{note}</div>}
      </div>
    </details>
  );
}

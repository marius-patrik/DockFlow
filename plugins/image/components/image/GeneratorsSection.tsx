import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = ImageOutputs['get'];
type Format = 'png' | 'jpeg' | 'gif' | 'svg';
type Metadata = 'none' | 'copyright' | 'contact' | 'all';
type ColourSpace = 'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3';
type Location = 'assets-folder' | 'document-folder' | 'custom';
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 35 panel section: generators & asset export (§1) — layer-name
 * asset plan with diagnostics, per-document enable + folder, run
 * generators, Export Layers/Artboards/Layer Comps (files or PDF),
 * Quick Export with remembered settings, Export As controls.
 * All processing is server-side via image.* (auto-MCP). */
export function GeneratorsSection({ doc }: { doc: Doc }) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const trpc = getImageHost().useImageApi();
  const [note, setNote] = useState('');
  const [folder, setFolder] = useState('');
  const [format, setFormat] = useState<Format>('png');
  const [scale, setScale] = useState(1);
  const [suffix, setSuffix] = useState('');
  const [quality, setQuality] = useState(90);
  const [transparency, setTransparency] = useState(true);
  const [matte, setMatte] = useState('#ffffff');
  const [metadata, setMetadata] = useState<Metadata>('copyright');
  const [colourSpace, setColourSpace] = useState<ColourSpace>('srgb');
  const [embedProfile, setEmbedProfile] = useState(true);
  const [trim, setTrim] = useState(false);
  const [location, setLocation] = useState<Location>('assets-folder');
  const catalogue = useQuery(trpc.image.generatorCatalogue.queryOptions(undefined));
  const plan = useQuery(trpc.image.generatorPlan.queryOptions({ id: doc.id }));
  const settings = {
    format,
    scale,
    suffix,
    quality,
    transparency,
    matte,
    metadata,
    colourSpace,
    embedProfile,
    trim,
  };
  const describe = (result: unknown) => {
    const value = result as {
      files?: unknown[];
      errors?: { path: string; error: string }[];
      folder?: string;
      stale?: string[];
      name?: string;
      pages?: number;
    };
    if (value.pages !== undefined) return `${value.name}: ${value.pages} pages`;
    const stale = value.stale?.length ? `, stale: ${value.stale.join(', ')}` : '';
    const errors = value.errors?.length
      ? `, errors: ${value.errors.map((item) => `${item.path} (${item.error})`).join('; ')}`
      : '';
    return `${value.files?.length ?? 0} files -> ${value.folder ?? ''}${stale}${errors}`;
  };
  const onDone = <TResult,>() => ({
    onSuccess: (result: TResult) => {
      setNote(describe(result));
      fireAndForget('refresh image generator plan', plan.refetch());
    },
    onError: (error: { message: string }) => setNote(error.message),
  });
  const setEnabled = useMutation(trpc.image.setGeneratorsEnabled.mutationOptions(onDone()));
  const run = useMutation(trpc.image.runGenerators.mutationOptions(onDone()));
  const exportLayers = useMutation(trpc.image.exportLayersToFiles.mutationOptions(onDone()));
  const exportArtboards = useMutation(trpc.image.exportArtboards.mutationOptions(onDone()));
  const exportComps = useMutation(trpc.image.exportLayerComps.mutationOptions(onDone()));
  const quick = useMutation(trpc.image.quickExport.mutationOptions(onDone()));
  const exportAs = useMutation(
    trpc.image.exportAs.mutationOptions({
      onSuccess: (result) => {
        const bytes = Uint8Array.from(atob(result.base64), (char) => char.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes]));
        const link = document.createElement('a');
        link.href = url;
        link.download = result.name;
        link.click();
        URL.revokeObjectURL(url);
        setNote(`${result.name}: ${result.width}x${result.height}, ${result.bytes} bytes`);
      },
      onError: (error) => setNote(error.message),
    }),
  );
  const enabled = plan.data?.state.enabled ?? false;

  return (
    <details>
      <summary className="cursor-pointer font-medium">{t('imageGenerators.title')}</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.cases} generator/export cases ({catalogue.data.summary.handled}{' '}
            handled, {catalogue.data.summary.partial} partial)
          </div>
        )}
        <div className={rowCls}>
          <label className="flex items-center gap-1">
            <input
              aria-label={t('imageGenerators.enable')}
              type="checkbox"
              checked={enabled}
              onChange={(event) =>
                setEnabled.mutate({
                  id: doc.id,
                  enabled: event.target.checked,
                  folder: folder || undefined,
                })
              }
            />
            {t('imageGenerators.enable')}
          </label>
          <input
            aria-label={t('imageGenerators.folder')}
            className={inputCls}
            placeholder={plan.data?.state.folderName ?? t('imageGenerators.folder')}
            value={folder}
            onChange={(event) => setFolder(event.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => run.mutate({ id: doc.id, folder: folder || undefined })}
          >
            {t('imageGenerators.run')}
          </Button>
        </div>
        <div className="text-xs opacity-80">
          {t('imageGenerators.plan')}:{' '}
          {plan.data?.assets.length
            ? plan.data.assets.map((asset) => asset.relativePath).join(', ')
            : t('imageGenerators.noAssets')}
        </div>
        {plan.data?.diagnostics.map((diagnostic) => (
          <div
            key={`${diagnostic.layerId}-${diagnostic.token}-${diagnostic.code}`}
            className="text-xs"
          >
            {diagnostic.layerName}: {diagnostic.message}
          </div>
        ))}
        <div className={rowCls}>
          <label className="flex items-center gap-1">
            {t('imageGenerators.format')}
            <select
              aria-label={t('imageGenerators.format')}
              className={inputCls}
              value={format}
              onChange={(event) => setFormat(event.target.value as Format)}
            >
              <option value="png">PNG</option>
              <option value="jpeg">JPEG</option>
              <option value="gif">GIF</option>
              <option value="svg">SVG</option>
            </select>
          </label>
          <div className="flex items-center gap-1">
            {t('imageGenerators.scale')}
            <NumericInput
              aria-label={t('imageGenerators.scale')}
              className={inputCls}
              min={0.1}
              max={8}
              step={0.25}
              value={scale}
              onChange={setScale}
            />
          </div>
          <label className="flex items-center gap-1">
            {t('imageGenerators.suffix')}
            <input
              aria-label={t('imageGenerators.suffix')}
              className={inputCls}
              value={suffix}
              onChange={(event) => setSuffix(event.target.value)}
            />
          </label>
          <div className="flex items-center gap-1">
            {t('imageGenerators.quality')}
            <NumericInput
              aria-label={t('imageGenerators.quality')}
              className={inputCls}
              min={1}
              max={100}
              value={quality}
              onChange={setQuality}
            />
          </div>
          <label className="flex items-center gap-1">
            <input
              aria-label={t('imageGenerators.transparency')}
              type="checkbox"
              checked={transparency}
              onChange={(event) => setTransparency(event.target.checked)}
            />
            {t('imageGenerators.transparency')}
          </label>
          <label className="flex items-center gap-1">
            {t('imageGenerators.matte')}
            <input
              aria-label={t('imageGenerators.matte')}
              className={inputCls}
              value={matte}
              onChange={(event) => setMatte(event.target.value)}
            />
          </label>
          <label className="flex items-center gap-1">
            {t('imageGenerators.metadata')}
            <select
              aria-label={t('imageGenerators.metadata')}
              className={inputCls}
              value={metadata}
              onChange={(event) => setMetadata(event.target.value as Metadata)}
            >
              <option value="none">none</option>
              <option value="copyright">copyright</option>
              <option value="contact">contact</option>
              <option value="all">all</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            {t('imageGenerators.colourSpace')}
            <select
              aria-label={t('imageGenerators.colourSpace')}
              className={inputCls}
              value={colourSpace}
              onChange={(event) => setColourSpace(event.target.value as ColourSpace)}
            >
              <option value="srgb">sRGB</option>
              <option value="adobe-rgb">Adobe RGB</option>
              <option value="prophoto">ProPhoto</option>
              <option value="display-p3">Display P3</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            <input
              aria-label={t('imageGenerators.embedProfile')}
              type="checkbox"
              checked={embedProfile}
              onChange={(event) => setEmbedProfile(event.target.checked)}
            />
            {t('imageGenerators.embedProfile')}
          </label>
          <label className="flex items-center gap-1">
            <input
              aria-label={t('imageGenerators.trim')}
              type="checkbox"
              checked={trim}
              onChange={(event) => setTrim(event.target.checked)}
            />
            {t('imageGenerators.trim')}
          </label>
        </div>
        <div className={rowCls}>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              exportLayers.mutate({ id: doc.id, settings, folder: folder || undefined })
            }
          >
            {t('imageGenerators.exportLayers')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              exportArtboards.mutate({ id: doc.id, settings, folder: folder || undefined })
            }
          >
            {t('imageGenerators.exportArtboards')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => exportArtboards.mutate({ id: doc.id, settings, toPdf: true })}
          >
            {t('imageGenerators.exportArtboards')} {t('imageGenerators.toPdf')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              exportComps.mutate({ id: doc.id, settings, folder: folder || undefined })
            }
          >
            {t('imageGenerators.exportComps')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => exportComps.mutate({ id: doc.id, settings, toPdf: true })}
          >
            {t('imageGenerators.exportComps')} {t('imageGenerators.toPdf')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => exportAs.mutate({ id: doc.id, settings })}
          >
            {t('imageGenerators.exportAs')}
          </Button>
        </div>
        <div className={rowCls}>
          <label className="flex items-center gap-1">
            {t('imageGenerators.location')}
            <select
              aria-label={t('imageGenerators.location')}
              className={inputCls}
              value={location}
              onChange={(event) => setLocation(event.target.value as Location)}
            >
              <option value="assets-folder">assets-folder</option>
              <option value="document-folder">document-folder</option>
              <option value="custom">custom</option>
            </select>
          </label>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              quick.mutate({
                id: doc.id,
                settings: { ...settings, format: format === 'jpeg' ? 'jpeg' : 'png' },
                location,
                folder: folder || undefined,
              })
            }
          >
            {t('imageGenerators.quickExport')}
          </Button>
          {catalogue.data && (
            <span className="opacity-80">
              {t('imageGenerators.hooks')}: {catalogue.data.hooks.length}
            </span>
          )}
        </div>
        {note && <div className="text-xs opacity-80">{note}</div>}
      </div>
    </details>
  );
}

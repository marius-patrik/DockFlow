import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
type LutFormat = 'cube' | '3dl' | 'look' | 'icc';
type PathsFormat = 'ai' | 'eps';
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

function download(name: string, base64: string) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes]));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** Slice 38 panel section: export extras (§1) — colour lookup table
 * export from the adjustment stack, Package/collect linked assets +
 * fonts report, paths export to Illustrator. Server-side via image.*. */
export function ExportExtrasSection({ doc }: { doc: Doc }) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const [note, setNote] = useState('');
  const [lutFormat, setLutFormat] = useState<LutFormat>('cube');
  const [lutSize, setLutSize] = useState(33);
  const [pathsFormat, setPathsFormat] = useState<PathsFormat>('ai');
  const [folder, setFolder] = useState('');
  const catalogue = useQuery(trpc.image.exportExtrasCatalogue.queryOptions(undefined));
  const exportLut = useMutation(
    trpc.image.exportColourLookup.mutationOptions({
      onSuccess: (result) => {
        download(result.name, result.base64);
        setNote(
          `${result.name}: ${result.size}^3, ${result.bytes} bytes` +
            (result.warnings.length ? ` — ${result.warnings.join(' ')}` : ''),
        );
      },
      onError: (error) => setNote(error.message),
    }),
  );
  const packageDoc = useMutation(
    trpc.image.packageDocument.mutationOptions({
      onSuccess: (result) =>
        setNote(
          `${result.folder}: ${result.files.length} files, ${result.assets.length} assets, ` +
            `${result.fonts.length} fonts` +
            (result.warnings.length ? ` — ${result.warnings.join(' ')}` : '') +
            (result.errors.length
              ? ` — errors: ${result.errors.map((e) => `${e.path} (${e.error})`).join('; ')}`
              : ''),
        ),
      onError: (error) => setNote(error.message),
    }),
  );
  const exportPaths = useMutation(
    trpc.image.exportPaths.mutationOptions({
      onSuccess: (result) => {
        download(result.name, result.base64);
        setNote(`${result.name}: ${result.paths.length} paths, ${result.bytes} bytes`);
      },
      onError: (error) => setNote(error.message),
    }),
  );

  return (
    <details>
      <summary className="cursor-pointer font-medium">{t('imageExportExtras.title')}</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            {catalogue.data.summary.cases} export cases ({catalogue.data.summary.handled} handled,{' '}
            {catalogue.data.summary.partial} partial)
          </div>
        )}
        <div className={rowCls}>
          <label className="flex items-center gap-1">
            {t('imageExportExtras.lutFormat')}
            <ChoiceSelect
              aria-label={t('imageExportExtras.lutFormat')}
              className={inputCls}
              value={lutFormat}
              onValueChange={(event) => setLutFormat(event as LutFormat)}
            >
              <option value="cube">.cube</option>
              <option value="3dl">.3dl</option>
              <option value="look">.look</option>
              <option value="icc">.icc</option>
            </ChoiceSelect>
          </label>
          <div className="flex items-center gap-1">
            {t('imageExportExtras.lutSize')}
            <NumericInput
              aria-label={t('imageExportExtras.lutSize')}
              className={`${inputCls} w-16`}
              min={2}
              max={64}
              value={lutSize}
              onChange={setLutSize}
            />
          </div>
          <Button
            size="sm"
            onClick={() => exportLut.mutate({ id: doc.id, format: lutFormat, size: lutSize })}
          >
            {t('imageExportExtras.exportLut')}
          </Button>
        </div>
        <div className={rowCls}>
          <Input
            aria-label={t('imageExportExtras.folder')}
            className={`${inputCls} min-w-40 flex-1`}
            placeholder={t('imageExportExtras.folder')}
            value={folder}
            onChange={(event) => setFolder(event.target.value)}
          />
          <Button
            size="sm"
            onClick={() => packageDoc.mutate({ id: doc.id, folder: folder || undefined })}
          >
            {t('imageExportExtras.package')}
          </Button>
        </div>
        <div className={rowCls}>
          <label className="flex items-center gap-1">
            {t('imageExportExtras.pathsFormat')}
            <ChoiceSelect
              aria-label={t('imageExportExtras.pathsFormat')}
              className={inputCls}
              value={pathsFormat}
              onValueChange={(event) => setPathsFormat(event as PathsFormat)}
            >
              <option value="ai">.ai</option>
              <option value="eps">.eps</option>
            </ChoiceSelect>
          </label>
          <Button size="sm" onClick={() => exportPaths.mutate({ id: doc.id, format: pathsFormat })}>
            {t('imageExportExtras.exportPaths')}
          </Button>
        </div>
        {note && <div className="text-xs opacity-80">{note}</div>}
      </div>
    </details>
  );
}

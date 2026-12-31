import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { OptionalNumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { altTextFromFilename } from '../../functions/alt-text-from-filename';
import { cropForAspect } from '../../functions/crop-for-aspect';
import { defaultPictureFormat } from '../../functions/default-picture-format';
import { normalizePictureFormat } from '../../functions/normalize-picture-format';
import {
  COMPRESS_PPI_PRESETS,
  CROP_ASPECT_PRESETS,
  PICTURE_ACCEPT,
  type PictureFormat,
} from '../../functions/picture-format';
import { resetPictureFormat } from '../../functions/reset-picture-format';
import { resizePicture } from '../../functions/resize-picture';
import type { DocumentApi } from '../document-host/document-host-types';
import { getDocumentHost } from '../document-host/get-document-host';
import { HoverAnimatedIcon } from '../pdf/animated-icon';

/**
 * Transient Insert > Pictures bar (find/insert-bar pattern, no in-panel
 * toolbar): insert from file/clipboard/camera, and with a picture
 * selected its Word formatting — size + lock aspect + reset, crop,
 * corrections, colour, border, alt text, change picture, compress.
 * Engine: packages/client/src/lib/document/picture-format.ts; contract
 * .agents/requirements/document-insert-pictures.md.
 */

type TrpcClient = DocumentApi;

async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** Prepare one picked/pasted/dropped file server-side into a node. */
export async function preparePictureNode(client: TrpcClient, file: File) {
  const prepared = await client.document.insert.picturePrepare.mutate({
    name: file.name,
    base64: await fileToBase64(file),
  });
  const alt = altTextFromFilename(file.name);
  return {
    type: 'image',
    attrs: {
      src: prepared.dataUrl,
      alt,
      pictureFormat: defaultPictureFormat(prepared.width, prepared.height, alt),
    },
  };
}

export async function insertPictureFile(
  editor: Editor,
  client: TrpcClient,
  file: File,
): Promise<void> {
  const node = await preparePictureNode(client, file);
  editor
    .chain()
    .focus()
    .insertContent(node as never)
    .run();
}

function selectedPicture(editor: Editor): { src: string; format: PictureFormat } | null {
  if (!editor.isActive('image')) return null;
  const attrs = editor.getAttributes('image');
  return {
    src: String(attrs.src ?? ''),
    format: normalizePictureFormat({
      ...(attrs.pictureFormat ?? {}),
      altText: attrs.pictureFormat?.altText ?? attrs.alt ?? '',
    }),
  };
}

export function DocumentPictureBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t } = useTranslation();
  const client = getDocumentHost().useDocumentApi();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const changeRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ppi, setPpi] = useState(150);
  const [, setTick] = useState(0);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);

  // Re-render on selection/transaction so the format controls track
  // the selected picture.
  useEffect(() => {
    const bump = () => setTick((tick) => tick + 1);
    editor.on('selectionUpdate', bump);
    editor.on('transaction', bump);
    return () => {
      editor.off('selectionUpdate', bump);
      editor.off('transaction', bump);
    };
  }, [editor]);

  const picture = selectedPicture(editor);
  const src = picture?.src ?? '';
  useEffect(() => {
    if (!src) {
      setNatural(null);
      return;
    }
    const image = new window.Image();
    image.onload = () => setNatural({ width: image.naturalWidth, height: image.naturalHeight });
    image.src = src;
  }, [src]);

  const aspect = natural && natural.height > 0 ? natural.width / natural.height : 1;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  const insertFiles = (files: FileList | File[]) =>
    run(async () => {
      for (const file of [...files]) await insertPictureFile(editor, client, file);
    });

  const insertFromClipboard = () =>
    run(async () => {
      if (!navigator.clipboard?.read) {
        throw new Error(
          t(
            'document.pictureClipboardUnavailable',
            'Clipboard reading is not available here; paste into the document instead.',
          ),
        );
      }
      const items = await navigator.clipboard.read();
      let inserted = 0;
      for (const item of items) {
        const type = item.types.find((entry) => entry.startsWith('image/'));
        if (!type) continue;
        const blob = await item.getType(type);
        await insertPictureFile(
          editor,
          client,
          new File([blob], `clipboard.${type.split('/')[1] ?? 'png'}`, { type }),
        );
        inserted += 1;
      }
      if (!inserted) {
        throw new Error(t('document.pictureClipboardEmpty', 'No picture on the clipboard.'));
      }
    });

  const applyFormat = (format: PictureFormat) => {
    editor
      .chain()
      .focus()
      .updateAttributes('image', {
        pictureFormat: format,
        alt: format.decorative ? '' : format.altText,
      })
      .run();
  };

  const patch = (partial: Partial<PictureFormat>) => {
    if (picture) applyFormat(normalizePictureFormat({ ...picture.format, ...partial }));
  };

  const changePicture = (file: File) =>
    run(async () => {
      if (!picture) return;
      const prepared = await client.document.insert.picturePrepare.mutate({
        name: file.name,
        base64: await fileToBase64(file),
      });
      // Keep size and formatting; only the source (and natural size) change.
      editor
        .chain()
        .focus()
        .updateAttributes('image', { src: prepared.dataUrl, pictureFormat: picture.format })
        .run();
    });

  const compress = () =>
    run(async () => {
      if (!picture) return;
      const match = /^data:[^;]+;base64,(.*)$/.exec(picture.src);
      if (!match) {
        throw new Error(
          t('document.pictureCompressEmbeddedOnly', 'Only embedded pictures can be compressed.'),
        );
      }
      const prepared = await client.document.insert.picturePrepare.mutate({
        name: 'picture.png',
        base64: match[1] ?? '',
        compress: { widthCm: picture.format.widthCm, ppi },
      });
      editor
        .chain()
        .focus()
        .updateAttributes('image', { src: prepared.dataUrl, pictureFormat: picture.format })
        .run();
    });

  const slider = (
    label: string,
    value: number,
    min: number,
    max: number,
    onChange: (value: number) => void,
  ) => (
    <label className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        className="w-20"
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <span className="w-8 tabular-nums">{value}</span>
    </label>
  );

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-(--shell-background) px-2 py-1">
      <input
        ref={fileRef}
        type="file"
        accept={PICTURE_ACCEPT}
        multiple
        className="hidden"
        onChange={(event) => {
          if (event.target.files?.length) void insertFiles(event.target.files);
          event.target.value = '';
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          if (event.target.files?.length) void insertFiles(event.target.files);
          event.target.value = '';
        }}
      />
      <input
        ref={changeRef}
        type="file"
        accept={PICTURE_ACCEPT}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void changePicture(file);
          event.target.value = '';
        }}
      />
      <Button
        size="sm"
        className="h-7 text-xs"
        disabled={busy}
        onClick={() => fileRef.current?.click()}
      >
        {t('document.pictureFromFile', 'Picture from file')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-7 text-xs"
        disabled={busy}
        onClick={() => void insertFromClipboard()}
      >
        {t('document.pictureFromClipboard', 'From clipboard')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-7 text-xs"
        disabled={busy}
        onClick={() => cameraRef.current?.click()}
      >
        {t('document.pictureFromCamera', 'From camera')}
      </Button>
      {picture ? (
        <>
          <label
            htmlFor="document-picture-width"
            className="flex items-center gap-1 text-xs text-muted-foreground"
          >
            {t('document.pictureWidth', 'Width (cm)')}
            <OptionalNumericInput
              id="document-picture-width"
              min={0.1}
              max={100}
              step={0.1}
              className="h-7 w-16 text-xs"
              value={picture.format.widthCm}
              onChange={(widthCm) =>
                applyFormat(resizePicture(picture.format, { widthCm }, aspect))
              }
            />
          </label>
          <label
            htmlFor="document-picture-height"
            className="flex items-center gap-1 text-xs text-muted-foreground"
          >
            {t('document.pictureHeight', 'Height (cm)')}
            <OptionalNumericInput
              id="document-picture-height"
              min={0.1}
              max={100}
              step={0.1}
              className="h-7 w-16 text-xs"
              value={picture.format.heightCm}
              onChange={(heightCm) =>
                applyFormat(resizePicture(picture.format, { heightCm }, aspect))
              }
            />
          </label>
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <Checkbox
              checked={picture.format.lockAspect}
              onCheckedChange={(event) => patch({ lockAspect: event })}
            />
            {t('document.pictureLockAspect', 'Lock aspect ratio')}
          </label>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() =>
              natural &&
              applyFormat(resetPictureFormat(picture.format, natural.width, natural.height))
            }
          >
            {t('document.pictureReset', 'Reset picture')}
          </Button>
          {slider(
            t('document.pictureCropLeft', 'Crop L %'),
            Math.round(picture.format.crop.left),
            0,
            90,
            (value) => patch({ crop: { ...picture.format.crop, left: value } }),
          )}
          {slider(
            t('document.pictureCropTop', 'Crop T %'),
            Math.round(picture.format.crop.top),
            0,
            90,
            (value) => patch({ crop: { ...picture.format.crop, top: value } }),
          )}
          {slider(
            t('document.pictureCropRight', 'Crop R %'),
            Math.round(picture.format.crop.right),
            0,
            90,
            (value) => patch({ crop: { ...picture.format.crop, right: value } }),
          )}
          {slider(
            t('document.pictureCropBottom', 'Crop B %'),
            Math.round(picture.format.crop.bottom),
            0,
            90,
            (value) => patch({ crop: { ...picture.format.crop, bottom: value } }),
          )}
          {CROP_ASPECT_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              size="sm"
              variant="ghost"
              className="h-7 px-1.5 text-xs"
              onClick={() =>
                natural &&
                patch({ crop: cropForAspect(natural.width, natural.height, preset.ratio) })
              }
            >
              {preset.label}
            </Button>
          ))}
          {slider(
            t('document.pictureBrightness', 'Brightness'),
            picture.format.brightness,
            -100,
            100,
            (value) => patch({ brightness: value }),
          )}
          {slider(
            t('document.pictureContrast', 'Contrast'),
            picture.format.contrast,
            -100,
            100,
            (value) => patch({ contrast: value }),
          )}
          {slider(
            t('document.pictureSaturation', 'Saturation'),
            picture.format.saturation,
            -100,
            100,
            (value) => patch({ saturation: value }),
          )}
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            {t('document.pictureBorder', 'Border')}
            <ColorPicker
              compact
              label={t('document.pictureBorder', 'Border')}
              value={picture.format.borderColor ?? '#000000'}
              onChange={(borderColor) =>
                patch({
                  borderColor,
                  borderWidthPt: picture.format.borderWidthPt || 1,
                })
              }
            />
          </div>
          {slider(
            t('document.pictureBorderWidth', 'Border pt'),
            picture.format.borderWidthPt,
            0,
            12,
            (value) => patch({ borderWidthPt: value }),
          )}
          <Input
            className="h-7 w-44 text-xs"
            placeholder={t('document.pictureAltText', 'Alt text')}
            aria-label={t('document.pictureAltText', 'Alt text')}
            value={picture.format.altText}
            disabled={picture.format.decorative}
            onChange={(event) => patch({ altText: event.target.value })}
          />
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <Checkbox
              checked={picture.format.decorative}
              onCheckedChange={(event) => patch({ decorative: event })}
            />
            {t('document.pictureDecorative', 'Decorative')}
          </label>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            disabled={busy}
            onClick={() => changeRef.current?.click()}
          >
            {t('document.pictureChange', 'Change picture')}
          </Button>
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            {t('document.pictureCompress', 'Compress')}
            <ChoiceSelect
              className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
              value={ppi}
              aria-label={t('document.pictureCompress', 'Compress')}
              onValueChange={(event) => setPpi(Number(event))}
            >
              {COMPRESS_PPI_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {preset} ppi
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            disabled={busy}
            onClick={() => void compress()}
          >
            {t('document.apply', 'Apply')}
          </Button>
        </>
      ) : (
        <span className="text-xs text-muted-foreground">
          {t('document.pictureSelectHint', 'Select a picture to format it.')}
        </span>
      )}
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
      <span className="flex-1" />
      <Button
        size="sm"
        variant="ghost"
        className="size-7 p-0"
        aria-label={t('document.close', 'Close')}
        onClick={onClose}
      >
        <HoverAnimatedIcon icon={XIcon} className="size-4" />
      </Button>
    </div>
  );
}

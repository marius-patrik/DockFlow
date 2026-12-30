import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Upload } from '@dockflow/lib/components/AnimatedIcon';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { resolveWallpaperVars } from '@dockflow/lib/wallpaper/resolve-wallpaper-vars';
import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getPreferencesHost } from '../preferences-host/get-preferences-host';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(file);
  });
}

/**
 * Custom wallpaper source control (`appearance.wallpaperCustom`):
 * upload an image (processed and stored server-side; the setting
 * keeps the `/api/wallpaper/<sha256>` reference), paste an image URL,
 * preview the result, or remove it back to no wallpaper. Uploading
 * or removing also switches `appearance.wallpaper` so the change is
 * visible immediately instead of waiting for a second control.
 */
export function WallpaperControl({
  id,
  value,
  describedBy,
  invalid,
  onChange,
  onSelectWallpaper,
}: {
  id: string;
  value: unknown;
  describedBy: string | undefined;
  invalid: boolean;
  onChange: (value: unknown) => void;
  onSelectWallpaper: (choice: string) => void;
}) {
  const { t } = useTranslation();
  const trpc = getPreferencesHost().usePreferencesApi();
  const upload = useMutation(trpc.wallpaper.upload.mutationOptions());
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const text = typeof value === 'string' ? value : '';
  const preview = resolveWallpaperVars({
    'appearance.wallpaper': 'custom',
    'appearance.wallpaperCustom': text,
  });
  const previewImage = preview.active ? preview.vars['--window-backdrop-image'] : null;
  const uploaded = /^\/api\/wallpaper\/[0-9a-f]{64}$/.test(text.trim());

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.add({
        title: t('settingsForm.wallpaperTooLarge', {
          defaultValue: 'Wallpaper image exceeds 10 MB',
        }),
      });
      return;
    }
    setBusy(true);
    try {
      const result = await upload.mutateAsync({ dataBase64: await fileToBase64(file) });
      onChange(result.url);
      onSelectWallpaper('custom');
      toast.add({
        title: t('settingsForm.wallpaperUploaded', { defaultValue: 'Wallpaper uploaded' }),
      });
    } catch (error) {
      toast.add({
        title: t('settingsForm.wallpaperUploadFailed', {
          defaultValue: 'Wallpaper upload failed',
        }),
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {previewImage ? (
        <div
          role="img"
          aria-label={t('settingsForm.wallpaperPreview', {
            defaultValue: 'Custom wallpaper preview',
          })}
          className="h-24 w-full rounded-md border border-border bg-cover bg-center"
          style={{ backgroundImage: previewImage }}
        />
      ) : null}
      <div className="flex min-w-0 items-center gap-2">
        <Input
          id={id}
          type="text"
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          value={uploaded ? '' : text}
          placeholder={
            uploaded
              ? t('settingsForm.wallpaperUploadedImage', { defaultValue: 'Uploaded image' })
              : t('settingsForm.wallpaperUrlPlaceholder', {
                  defaultValue: 'https://example.com/wallpaper.jpg',
                })
          }
          onChange={(event) => onChange(event.target.value)}
        />
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/tiff"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(event) => {
            fireAndForget('apply chosen wallpaper file', onFile(event.target.files?.[0]));
            event.target.value = '';
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
        >
          <Upload className="size-4" />
          {busy
            ? t('settingsForm.wallpaperUploading', { defaultValue: 'Uploading…' })
            : t('settingsForm.wallpaperUpload', { defaultValue: 'Upload' })}
        </Button>
        {text ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              onChange('');
              onSelectWallpaper('none');
            }}
          >
            {t('settingsForm.wallpaperRemove', { defaultValue: 'Remove' })}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

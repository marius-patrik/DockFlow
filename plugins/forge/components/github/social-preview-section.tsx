import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { sniffSocialPreviewFormat } from '@dockflow/lib/sniff-social-preview-format';
import { validateSocialPreviewImage } from '@dockflow/lib/validate-social-preview-image';
import { useTRPC } from '@dockflow/sdk/trpc';
import { useQuery } from '@tanstack/react-query';
import { Download, ExternalLink, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SocialPreviewValidation } from '../../functions/github-discovery';
import { splitRepo } from './split-repo';

/** Social-preview image for the repo-home sidebar (PLAN row 92). */
export function SocialPreviewSection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { owner, repo } = splitRepo(fullName);
  const preview = useQuery(trpc.integrations.githubSocialPreview.queryOptions({ owner, repo }));
  const [candidate, setCandidate] = useState<{
    name: string;
    validation: SocialPreviewValidation;
  } | null>(null);
  const checkFile = async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let width: number | undefined;
    let height: number | undefined;
    try {
      const bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      bitmap.close();
    } catch (error) {
      ignoreCaughtError(
        'read social preview image dimensions',
        error,
        'an undecodable image reads as unknown dimensions for validation',
      );
      width = undefined;
      height = undefined;
    }
    setCandidate({
      name: file.name,
      validation: validateSocialPreviewImage({
        format: sniffSocialPreviewFormat(bytes),
        byteLength: bytes.length,
        width,
        height,
      }),
    });
  };
  return (
    <section className="grid gap-1.5">
      <h3 className="text-xs font-semibold">{t('repository.discovery.socialPreview')}</h3>
      {preview.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : preview.data?.image ? (
        <>
          <img
            src={`data:${preview.data.image.contentType};base64,${preview.data.image.dataBase64}`}
            alt={t('repository.discovery.socialPreviewAlt', { repo: fullName })}
            className="w-full rounded-md border border-border"
          />
          <Button
            size="sm"
            variant="ghost"
            className="h-6 justify-start px-1 text-xs"
            onClick={() => {
              const link = document.createElement('a');
              link.href = `data:${preview.data?.image?.contentType};base64,${preview.data?.image?.dataBase64}`;
              link.download = `${repo}-social-preview.png`;
              link.click();
            }}
          >
            <Download className="size-3.5" /> {t('repository.discovery.downloadPreview')}
          </Button>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">{t('repository.discovery.noPreviewImage')}</p>
      )}
      {preview.data ? (
        <>
          <p className="text-caption text-muted-foreground">
            {preview.data.usesCustomImage === true
              ? t('repository.discovery.customPreview')
              : preview.data.usesCustomImage === false
                ? t('repository.discovery.generatedPreview')
                : t('repository.discovery.customPreviewUnknown')}
          </p>
          <p className="text-caption text-muted-foreground">{preview.data.note}</p>
          <p className="text-caption text-muted-foreground">
            {t('repository.discovery.uploadPreviewHint')}
          </p>
          <label className="inline-flex h-6 cursor-pointer items-center gap-1 px-1 text-xs hover:bg-accent">
            <Upload className="size-3.5" /> {t('repository.discovery.uploadPreview')}
            <input
              type="file"
              accept="image/png,image/jpeg,image/gif"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void checkFile(file);
              }}
            />
          </label>
          {candidate ? (
            <div className="grid gap-0.5 text-caption">
              <p className={candidate.validation.ok ? 'text-muted-foreground' : 'text-destructive'}>
                {candidate.name}:{' '}
                {candidate.validation.ok
                  ? t('repository.discovery.previewFileValid')
                  : t('repository.discovery.previewFileInvalid')}
              </p>
              {candidate.validation.errors.map((error) => (
                <p key={error} className="text-destructive">
                  {error}
                </p>
              ))}
              {candidate.validation.warnings.map((warning) => (
                <p key={warning} className="text-muted-foreground">
                  {warning}
                </p>
              ))}
            </div>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="h-6 justify-start px-1 text-xs"
            onClick={() => window.open(preview.data?.settingsUrl, '_blank', 'noopener')}
          >
            <ExternalLink className="size-3.5" /> {t('repository.discovery.openGitHubSettings')}
          </Button>
        </>
      ) : null}
    </section>
  );
}

import type { TFunction } from 'i18next';
import type { ProviderConfigStatus } from '@/lib/video-subtitles/part-02';

export function subtitleProviderStatusText(
  t: TFunction,
  provider: ProviderConfigStatus | undefined,
): string {
  if (!provider) return t('video.privacy.providerChecking');
  const source = t('video.privacy.providerSourceUser');
  if (provider.downloadConfigured) return t('video.privacy.providerReadyDownload', { source });
  if (provider.searchConfigured) return t('video.privacy.providerReadySearch', { source });
  return t('video.privacy.providerNotConfigured');
}

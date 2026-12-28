import { isSdhTrack, type SubtitlePreferences, type SubtitleStyle } from '@/lib/video-subtitles';

export interface PanelSubtitleTrack {
  index: number;
  codec: string;
  language: string | null;
  title: string | null;
  isDefault?: boolean;
  isForced?: boolean;
  bitmap?: boolean;
  ass: boolean;
  vttUrl: string;
  assUrl: string | null;
}

export function downloadTextFile(fileName: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function subtitleTrackLabel(track: PanelSubtitleTrack): string {
  return `${track.language ?? 'und'} · ${track.title ?? track.codec}${track.isForced ? ' · forced' : ''}${isSdhTrack(track) ? ' · SDH' : ''}${track.bitmap ? ' · bitmap (burn-in)' : ''}`;
}

export function subtitleProviderStatusText(
  t: (key: string, options?: Record<string, unknown>) => string,
  provider:
    | { downloadConfigured: boolean; searchConfigured: boolean; apiKeySource: string }
    | undefined,
): string {
  if (!provider) return t('video.privacy.providerChecking');
  const source = t(
    provider.apiKeySource === 'user'
      ? 'video.privacy.providerSourceUser'
      : 'video.privacy.providerSourceServer',
  );
  if (provider.downloadConfigured) return t('video.privacy.providerReadyDownload', { source });
  if (provider.searchConfigured) return t('video.privacy.providerReadySearch', { source });
  return t('video.privacy.providerNotConfigured');
}

export interface VideoSubtitlesSectionProps {
  currentPath: string;
  tracks: PanelSubtitleTrack[];
  subtitleIndex: number | null;
  secondaryIndex: number | null;
  onSelect: (track: PanelSubtitleTrack | null) => void;
  onSelectSecondary: (track: PanelSubtitleTrack | null) => void;
  onExternalVtt: (vtt: string, label: string) => void;
  style: SubtitleStyle;
  onStyle: (style: SubtitleStyle) => void;
  prefs: SubtitlePreferences;
  onPrefs: (prefs: SubtitlePreferences) => void;
}

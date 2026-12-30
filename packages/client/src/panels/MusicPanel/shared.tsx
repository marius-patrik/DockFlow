/** Shared Music panel declarations split from ../MusicPanel.tsx (god-file split). */
import { lazy } from 'react';
import { useTranslation } from 'react-i18next';
import type { MUSIC_COMMANDS, MusicShellCommand } from '@/lib/music-shell';
import { useKeyCommand } from '@/lib/use-key-command';

// Slice 25: heavy/rare views stay out of the initial panel chunk.
export const MusicNowPlayingView = lazy(() =>
  import('@/components/music/music-now-playing').then((module) => ({
    default: module.MusicNowPlayingView,
  })),
);
export const MusicPerformanceView = lazy(() =>
  import('@/components/music/music-performance-view').then((module) => ({
    default: module.MusicPerformanceView,
  })),
);

export interface Playable {
  autoplay?: boolean | undefined;
  trackId?: number | null | undefined;
  stationId?: number | undefined;
  episodeId?: number | undefined;
  resumeSec?: number | undefined;
  live?: boolean | undefined;
  title: string;
  artist: string;
  album?: string | undefined;
  artworkUrl?: string | null | undefined;
  url: string;
}

export function formatDuration(ms: number | null | undefined): string {
  if (!ms) return '';
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function MusicCommandBinding({
  def,
  handlerRef,
}: {
  def: (typeof MUSIC_COMMANDS)[number];
  handlerRef: { current: (command: MusicShellCommand) => void };
}) {
  const { t } = useTranslation();
  useKeyCommand({
    id: def.id,
    label: t(def.labelKey),
    category: t('music.title'),
    defaultBinding: def.defaultBinding,
    handler: () => handlerRef.current(def.command),
  });
  return null;
}

import { getMusicHost } from './music-host/get-music-host';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { formatNowPlaying } from '@dockflow/lib/format-now-playing';
import { getMusicNowPlaying } from '@dockflow/plugin-music/functions/get-music-now-playing';
import { runMusicShellCommand } from '@dockflow/plugin-music/functions/run-music-shell-command';
import { subscribeMusicNowPlaying } from '@dockflow/plugin-music/functions/subscribe-music-now-playing';
/**
 * music-status shell element (.agents/plans/music-app.md slice 21):
 * now-playing readout + transport in any shell region. Renders nothing
 * until the Music panel publishes a snapshot; click opens Music.
 */
import { Music2, Pause, Play, SkipForward } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { getMusicHost } from './music-host/get-music-host';
export function MusicStatusElement() {
  const { t } = useTranslation();
  const snapshot = useSyncExternalStore(
    subscribeMusicNowPlaying,
    getMusicNowPlaying,
    getMusicNowPlaying,
  );
  if (!snapshot) return null;
  const label = formatNowPlaying(snapshot);
  return (
    <span className="flex h-7 items-center gap-0.5 px-1">
      <span className="sr-only" role="status">
        {label}
      </span>
      <Tip content={label}>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="flex min-w-0 items-center gap-1.5 text-xs"
          aria-label={`${t('music.shellNowPlaying')}: ${label}`}
          onClick={() => getMusicHost().openPanel('music')}
        >
          <Music2 className="size-4 shrink-0" />
          <span className="max-w-44 truncate">{label}</span>
        </Button>
      </Tip>
      <Button
        variant="plain"
        size="none"
        type="button"
        className="flex size-6 items-center justify-center"
        aria-label={snapshot.playing ? t('music.shellPause') : t('music.shellPlay')}
        onClick={() => runMusicShellCommand('toggle')}
      >
        {snapshot.playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
      </Button>
      <Button
        variant="plain"
        size="none"
        type="button"
        className="flex size-6 items-center justify-center"
        aria-label={t('music.next')}
        onClick={() => runMusicShellCommand('next')}
      >
        <SkipForward className="size-3.5" />
      </Button>
    </span>
  );
}

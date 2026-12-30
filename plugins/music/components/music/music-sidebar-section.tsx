import { Button } from '@dockflow/lib/components/ui/button';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { fetchAllKeysetPages } from '@dockflow/lib/fetch-all-keyset-pages';
import { useQuery } from '@tanstack/react-query';
import { Music2, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/lib/auth-client';
import { formatNowPlaying } from '@/lib/format-now-playing';
import { getMusicNowPlaying } from '@/lib/get-music-now-playing';
import { openPanel } from '@/lib/layout';
import { requestMusicPlayback } from '@/lib/request-music-playback';
import { runMusicShellCommand } from '@/lib/run-music-shell-command';
import { subscribeMusicNowPlaying } from '@/lib/subscribe-music-now-playing';
import { useTRPC } from '@/lib/trpc';

/**
 * Compact Music view for the sidebar lower section (slice 22): the
 * same playback the Music tab owns, driven through the shell store —
 * now-playing transport plus a searchable library list that plays on
 * click (opening the Music tab so the panel handler mounts).
 */
export function MusicSidebarSection() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const { data: session } = getMusicHost().useSession();
  const client = { music: getMusicHost().useMusicClient() };
  const snapshot = useSyncExternalStore(subscribeMusicNowPlaying, getMusicNowPlaying);
  const [query, setQuery] = useState('');
  const library = useQuery({
    queryKey: trpc.music.library.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.library.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
    enabled: Boolean(session),
  });

  if (!session) {
    return <p className="px-2 py-1 text-xs text-muted-foreground">{t('music.shellSignIn')}</p>;
  }
  const folded = query.trim().toLowerCase();
  const tracks = (library.data ?? [])
    .filter(
      (track) =>
        !folded ||
        track.title.toLowerCase().includes(folded) ||
        track.artist.toLowerCase().includes(folded),
    )
    .slice(0, 100);

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center gap-1 px-2 py-1">
        <Music2 className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-sm">
          {snapshot ? formatNowPlaying(snapshot) : t('music.shellNothingPlaying')}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          type="button"
          aria-label={t('music.previous')}
          disabled={!snapshot}
          onClick={() => runMusicShellCommand('previous')}
          className="rounded-sm p-1 hover:bg-accent disabled:opacity-40"
        >
          <SkipBack className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          type="button"
          aria-label={snapshot?.playing ? t('music.shellPause') : t('music.shellPlay')}
          disabled={!snapshot}
          onClick={() => runMusicShellCommand('toggle')}
          className="rounded-sm p-1 hover:bg-accent disabled:opacity-40"
        >
          {snapshot?.playing ? <Pause className="size-4" /> : <Play className="size-4" />}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          type="button"
          aria-label={t('music.next')}
          disabled={!snapshot}
          onClick={() => runMusicShellCommand('next')}
          className="rounded-sm p-1 hover:bg-accent disabled:opacity-40"
        >
          <SkipForward className="size-4" />
        </Button>
      </div>
      <div className="shrink-0 px-2 pb-1">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('music.searchLibrary')}
          aria-label={t('music.searchLibrary')}
          className="w-full rounded-md border bg-background px-2 py-1 text-sm"
        />
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="min-w-0 p-1">
          {library.isPending ? (
            <Skeleton className="m-1 h-24" />
          ) : tracks.length === 0 ? (
            <p className="px-1.5 py-1 text-xs text-muted-foreground">{t('music.libraryEmpty')}</p>
          ) : (
            tracks.map((track) => (
              <Button
                variant="row"
                size="sm"
                key={track.id}
                type="button"
                onClick={() => {
                  getMusicHost().openPanel('music');
                  requestMusicPlayback({ trackIds: [track.id], label: track.title });
                }}
                className="flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-start text-sm hover:bg-accent"
              >
                <span className="min-w-0 flex-1 truncate">{track.title}</span>
                <span className="min-w-0 truncate text-caption text-muted-foreground">
                  {track.artist}
                </span>
              </Button>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

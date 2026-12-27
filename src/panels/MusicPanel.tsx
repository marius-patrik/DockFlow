import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TRPCOptionsProxy } from '@trpc/tanstack-react-query';
import {
  Disc3,
  Download,
  Heart,
  Link2,
  ListMusic,
  ListPlus,
  MonitorPlay,
  Music2,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MusicPlaylistView, MusicQueueView } from '@/components/music/music-queue-playlist-views';
import { PanelSidebar } from '@/components/PanelSidebar';
import { SignInRequired } from '@/components/PanelStates';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import {
  emptyQueue,
  type MusicQueueItem,
  type MusicQueueState,
  nextQueueIndex,
  previousQueueIndex,
} from '@/lib/music-queue';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import type { musicRouter } from '@/server/music';
import type { t as serverRouterFactory } from '@/server/procedure';

/**
 * musicRouter (src/server/music.ts) is not mounted on AppRouter yet, so the
 * shared useTRPC proxy type has no `music` branch. Type the same runtime
 * proxy against the music router directly for full procedure types; delete
 * this shim once `music: musicRouter` lands in src/server/trpc.ts.
 */
type MusicAppRouter = ReturnType<typeof serverRouterFactory.router<{ music: typeof musicRouter }>>;
type MusicTRPC = TRPCOptionsProxy<MusicAppRouter>;

interface Playable {
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string | null;
  url: string;
}

function formatDuration(ms: number | null | undefined): string {
  if (!ms) return '';
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function MusicPanel() {
  const { t } = useTranslation();
  const trpc = useTRPC() as unknown as MusicTRPC;
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [link, setLink] = useState('');
  const [attested, setAttested] = useState(false);
  const [nowPlaying, setNowPlaying] = useState<Playable | null>(null);
  const [playing, setPlaying] = useState(false);
  const [lyricsFor, setLyricsFor] = useState<{ artist: string; title: string } | null>(null);
  const [youtubeFor, setYoutubeFor] = useState<{ artist: string; title: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const graphRef = useRef<{ ctx: AudioContext; gain: GainNode } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [residency, setResidency] = useState<'client' | 'server'>('server');
  const [queue, setQueue] = useState<MusicQueueState>(emptyQueue);
  const [view, setView] = useState<'browse' | 'queue' | number>('browse');
  const [newPlaylist, setNewPlaylist] = useState('');
  const queueHydrated = useRef(false);

  const catalogue = useQuery({
    ...trpc.music.catalogueSearch.queryOptions({ query: submitted, limit: 25 }),
    enabled: submitted.length > 0 && Boolean(session),
  });
  const library = useQuery({
    ...trpc.music.library.queryOptions(),
    enabled: Boolean(session),
  });
  const lyrics = useQuery({
    ...trpc.music.lyrics.queryOptions(lyricsFor ?? { artist: '', title: '' }),
    enabled: Boolean(lyricsFor),
  });
  const youtube = useQuery({
    ...trpc.music.youtubeMatch.queryOptions(youtubeFor ?? { artist: '', title: '' }),
    enabled: Boolean(youtubeFor),
  });
  const addToLibrary = useMutation(trpc.music.addToLibrary.mutationOptions());
  const registerClient = useMutation(trpc.music.registerClientTrack.mutationOptions());
  const upload = useMutation(trpc.music.uploadToLibrary.mutationOptions());
  const acquire = useMutation(trpc.music.acquireFromLink.mutationOptions());
  const remove = useMutation(trpc.music.removeFromLibrary.mutationOptions());
  const favourite = useMutation(trpc.music.toggleFavourite.mutationOptions());
  const playlists = useQuery({
    ...trpc.music.playlists.queryOptions(),
    enabled: Boolean(session),
  });
  const savedQueue = useQuery({ ...trpc.music.queue.queryOptions(), enabled: Boolean(session) });
  const createPlaylist = useMutation(trpc.music.createPlaylist.mutationOptions());
  const renamePlaylist = useMutation(trpc.music.renamePlaylist.mutationOptions());
  const deletePlaylist = useMutation(trpc.music.deletePlaylist.mutationOptions());
  const duplicatePlaylist = useMutation(trpc.music.duplicatePlaylist.mutationOptions());
  const setPlaylistTracks = useMutation(trpc.music.setPlaylistTracks.mutationOptions());
  const addToPlaylist = useMutation(trpc.music.addToPlaylist.mutationOptions());
  const persistQueue = useMutation(trpc.music.setQueue.mutationOptions());

  const invalidatePlaylists = useCallback(
    () => queryClient.invalidateQueries({ queryKey: trpc.music.playlists.queryKey() }),
    [queryClient, trpc],
  );

  // Hydrate the persisted queue once; afterwards local state is truth and
  // every change is written back (debounced) so it survives reload.
  useEffect(() => {
    if (!savedQueue.data || queueHydrated.current) return;
    queueHydrated.current = true;
    setQueue({
      items: (savedQueue.data.items as MusicQueueItem[]) ?? [],
      currentIndex: savedQueue.data.currentIndex,
      contextLabel: savedQueue.data.contextLabel,
      shuffle: savedQueue.data.shuffle,
      repeat:
        savedQueue.data.repeat === 'all' || savedQueue.data.repeat === 'one'
          ? savedQueue.data.repeat
          : 'off',
    });
  }, [savedQueue.data]);

  const persistRef = useRef(persistQueue.mutate);
  persistRef.current = persistQueue.mutate;
  useEffect(() => {
    if (!queueHydrated.current) return;
    const timer = setTimeout(() => persistRef.current(queue), 800);
    return () => clearTimeout(timer);
  }, [queue]);

  const invalidateLibrary = useCallback(
    () => queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() }),
    [queryClient, trpc],
  );

  /** WebAudio graph: media element -> gain -> destination (EQ/analyser decks next slice). */
  const ensureGraph = useCallback(() => {
    if (graphRef.current || !audioRef.current) return;
    try {
      const ctx = new AudioContext();
      const source = ctx.createMediaElementSource(audioRef.current);
      const gain = ctx.createGain();
      source.connect(gain).connect(ctx.destination);
      graphRef.current = { ctx, gain };
    } catch {
      /* element plays directly */
    }
  }, []);

  const play = useCallback(
    (track: Playable) => {
      setNowPlaying(track);
      setLyricsFor({ artist: track.artist, title: track.title });
      requestAnimationFrame(() => {
        ensureGraph();
        void graphRef.current?.ctx.resume();
        void audioRef.current
          ?.play()
          .catch(() => toast.add({ type: 'error', title: 'Playback failed' }));
      });
    },
    [ensureGraph],
  );

  const toggle = useCallback(() => {
    if (!audioRef.current) return;
    if (playing) audioRef.current.pause();
    else void audioRef.current.play();
  }, [playing]);

  const libraryById = new Map((library.data ?? []).map((track) => [track.id, track]));

  const queueItemFor = (track: {
    id: number;
    title: string;
    artist: string;
    artworkUrl: string | null;
    previewUrl: string | null;
    durationMs: number | null;
  }): MusicQueueItem => ({
    trackId: track.id,
    title: track.title,
    artist: track.artist,
    artworkUrl: track.artworkUrl,
    url: track.previewUrl,
    durationMs: track.durationMs,
  });

  const playQueueItem = useCallback(
    (item: MusicQueueItem) => {
      const track = item.trackId != null ? libraryById.get(item.trackId) : undefined;
      const url = track?.residency === 'server' ? `/api/music/stream/${track.id}` : item.url;
      if (!url) {
        toast.add({
          type: 'error',
          title:
            track?.residency === 'client'
              ? 'On this device — re-choose the file to play'
              : 'No playable source yet — match YouTube or import',
        });
        return false;
      }
      play({ title: item.title, artist: item.artist, artworkUrl: item.artworkUrl, url });
      return true;
    },
    // libraryById is rebuilt each render; play is stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [library.data, play],
  );

  /** Replace the queue with a context (library/playlist) and play from index. */
  const playContext = (items: MusicQueueItem[], index: number, contextLabel: string) => {
    const next = { ...queue, items, currentIndex: index, contextLabel };
    setQueue(next);
    const item = items[index];
    if (item) playQueueItem(item);
  };

  const stepQueue = useCallback(
    (direction: 1 | -1, auto = false) => {
      const index = direction === 1 ? nextQueueIndex(queue, { auto }) : previousQueueIndex(queue);
      if (index < 0) {
        setPlaying(false);
        return;
      }
      if (index === queue.currentIndex && auto && audioRef.current) {
        audioRef.current.currentTime = 0;
        void audioRef.current.play();
        return;
      }
      setQueue({ ...queue, currentIndex: index });
      const item = queue.items[index];
      if (item) playQueueItem(item);
    },
    [queue, playQueueItem],
  );

  const enqueue = (item: MusicQueueItem, next: boolean) => {
    setQueue((current) => {
      const items = [...current.items];
      items.splice(next ? current.currentIndex + 1 : items.length, 0, item);
      return { ...current, items };
    });
    toast.add({ type: 'success', title: next ? t('music.playNext') : t('music.addedToQueue') });
  };

  useToolbarContributions('music', {
    actions: [
      {
        id: 'music.toggle',
        label: playing ? 'Pause' : 'Play',
        icon: playing ? Pause : Play,
        disabled: !nowPlaying,
        onSelect: toggle,
      },
      {
        id: 'music.previous',
        label: t('music.previous'),
        icon: SkipBack,
        disabled: !queue.items.length,
        onSelect: () => stepQueue(-1),
      },
      {
        id: 'music.next',
        label: t('music.next'),
        icon: SkipForward,
        disabled: !queue.items.length,
        onSelect: () => stepQueue(1),
      },
      {
        id: 'music.queue',
        label: t('music.queue'),
        icon: ListMusic,
        onSelect: () => setView('queue'),
      },
    ],
    status: nowPlaying
      ? [{ id: 'music.now', label: `${nowPlaying.artist} — ${nowPlaying.title}`, icon: Music2 }]
      : [],
  });

  useEffect(
    () => () => {
      void graphRef.current?.ctx.close().catch(() => {});
    },
    [],
  );

  if (!session) return <SignInRequired description={t('music.title')} />;

  const importFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of [...files]) {
      const title = file.name.replace(/\.[^.]+$/, '');
      if (residency === 'client') {
        await registerClient.mutateAsync({
          title,
          artist: '',
          album: '',
          relPath: file.name,
          sizeBytes: file.size,
        });
        play({ title, artist: 'This device', url: URL.createObjectURL(file) });
      } else {
        const buffer = await file.arrayBuffer();
        let binary = '';
        const bytes = new Uint8Array(buffer);
        for (let i = 0; i < bytes.length; i += 32768) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
        }
        await upload.mutateAsync({ filename: file.name, base64: btoa(binary) });
      }
    }
    await invalidateLibrary();
    toast.add({ type: 'success', title: 'Imported to library' });
  };

  const activePlaylist =
    typeof view === 'number' ? playlists.data?.find((p) => p.id === view) : undefined;
  const activePlaylistIds = Array.isArray(activePlaylist?.trackIds)
    ? (activePlaylist.trackIds as number[])
    : [];
  const activePlaylistTracks = activePlaylistIds
    .map((id) => libraryById.get(id))
    .filter((track): track is NonNullable<typeof track> => Boolean(track));

  return (
    <div className="flex h-full min-h-0">
      <PanelSidebar
        id="music"
        side="left"
        defaultWidth={288}
        className="flex flex-col gap-3 overflow-y-auto border-r p-3"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(query.trim());
          }}
          className="flex gap-2"
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search any song or artist…"
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <button type="submit" className="rounded-md border px-2" aria-label="Search">
            <Search className="size-4" />
          </button>
        </form>

        <div className="rounded-md border p-2">
          <p className="mb-2 flex items-center gap-1 text-sm font-medium">
            <Link2 className="size-4" /> Import from link
          </p>
          <input
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder="Magnet, YouTube, or free-provider link…"
            className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <label className="mt-2 flex items-start gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={attested}
              onChange={(event) => setAttested(event.target.checked)}
            />
            I have the right to download and import this content.
          </label>
          <button
            type="button"
            disabled={!link || !attested || acquire.isPending}
            className="mt-2 flex items-center gap-1 rounded-md border px-2 py-1 text-sm disabled:opacity-50"
            onClick={() =>
              acquire.mutate(
                { input: link, attested: true },
                {
                  onSuccess: () => {
                    toast.add({ type: 'success', title: 'Imported' });
                    void invalidateLibrary();
                  },
                  onError: (error) => toast.add({ type: 'error', title: error.message }),
                },
              )
            }
          >
            <Download className="size-4" />{' '}
            {acquire.isPending ? 'Downloading…' : 'Download + import'}
          </button>
        </div>

        <div className="rounded-md border p-2">
          <p className="mb-2 flex items-center gap-1 text-sm font-medium">
            <Upload className="size-4" /> Local files
          </p>
          <div className="flex gap-2 text-sm">
            {(['server', 'client'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setResidency(value)}
                className={`rounded-md border px-2 py-1 ${residency === value ? 'bg-muted font-medium' : ''}`}
              >
                {value === 'server' ? 'Keep in DB' : 'Keep on this device'}
              </button>
            ))}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="audio/*"
            multiple
            hidden
            onChange={(event) => void importFiles(event.target.files)}
          />
          <button
            type="button"
            className="mt-2 rounded-md border px-2 py-1 text-sm"
            onClick={() => fileRef.current?.click()}
          >
            Choose audio files…
          </button>
        </div>

        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">{t('music.playlists')}</p>
          <button
            type="button"
            className="flex items-center gap-1 text-xs underline"
            onClick={() => setView('queue')}
          >
            <ListMusic className="size-4" /> {t('music.queue')} ({queue.items.length})
          </button>
        </div>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!newPlaylist.trim()) return;
            createPlaylist.mutate(
              { name: newPlaylist.trim(), trackIds: [] },
              {
                onSuccess: () => {
                  setNewPlaylist('');
                  void invalidatePlaylists();
                },
              },
            );
          }}
        >
          <input
            value={newPlaylist}
            onChange={(event) => setNewPlaylist(event.target.value)}
            placeholder={t('music.newPlaylist')}
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <button type="submit" className="rounded-md border px-2" aria-label={t('music.create')}>
            <Plus className="size-4" />
          </button>
        </form>
        <div className="flex flex-col gap-1">
          {(playlists.data ?? []).map((playlist) => {
            const ids = Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [];
            return (
              <button
                key={playlist.id}
                type="button"
                onClick={() => setView(playlist.id)}
                className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted ${view === playlist.id ? 'bg-muted font-medium' : ''}`}
              >
                <ListMusic className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{playlist.name}</span>
                <span className="text-xs text-muted-foreground">{ids.length}</span>
              </button>
            );
          })}
          {playlists.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">{t('music.noPlaylists')}</p>
          )}
        </div>

        <p className="text-sm font-medium">Library</p>
        <div className="flex flex-col gap-1">
          {(library.data ?? []).map((track, trackIndex) => (
            <div
              key={track.id}
              className="flex items-center gap-2 rounded-md px-1 py-1 hover:bg-muted"
            >
              {track.artworkUrl ? (
                <img src={track.artworkUrl} alt="" className="size-8 rounded" />
              ) : (
                <Disc3 className="size-8 shrink-0 text-muted-foreground" />
              )}
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() =>
                  playContext((library.data ?? []).map(queueItemFor), trackIndex, 'Library')
                }
              >
                <span className="block truncate text-sm">{track.title}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {track.artist} · {track.residency}
                </span>
              </button>
              <button
                type="button"
                aria-label={t('music.playNext')}
                onClick={() => enqueue(queueItemFor(track), true)}
              >
                <SkipForward className="size-4" />
              </button>
              <button
                type="button"
                aria-label={t('music.addToQueue')}
                onClick={() => enqueue(queueItemFor(track), false)}
              >
                <ListPlus className="size-4" />
              </button>
              {(playlists.data?.length ?? 0) > 0 && (
                <select
                  aria-label={t('music.addToPlaylist')}
                  value=""
                  className="w-6 rounded border bg-background text-xs"
                  onChange={(event) => {
                    const playlistId = Number(event.target.value);
                    if (!playlistId) return;
                    addToPlaylist.mutate(
                      { id: playlistId, trackIds: [track.id] },
                      {
                        onSuccess: () => {
                          toast.add({ type: 'success', title: t('music.addedToPlaylist') });
                          void invalidatePlaylists();
                        },
                      },
                    );
                  }}
                >
                  <option value="">+</option>
                  {(playlists.data ?? []).map((playlist) => (
                    <option key={playlist.id} value={playlist.id}>
                      {playlist.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                aria-label="Favourite"
                onClick={() =>
                  favourite.mutate(
                    { id: track.id, favourite: !track.favourite },
                    { onSuccess: () => void invalidateLibrary() },
                  )
                }
              >
                <Heart className={`size-4 ${track.favourite ? 'fill-current' : ''}`} />
              </button>
              <button
                type="button"
                aria-label="Remove"
                onClick={() =>
                  remove.mutate({ id: track.id }, { onSuccess: () => void invalidateLibrary() })
                }
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
          {library.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nothing yet — search the catalogue or import files.
            </p>
          )}
        </div>
      </PanelSidebar>

      <main className="flex min-w-0 flex-1 flex-col overflow-y-auto p-4">
        {nowPlaying && (
          <div className="mb-4 flex items-center gap-3 rounded-lg border p-3">
            {nowPlaying.artworkUrl && (
              <img src={nowPlaying.artworkUrl} alt="" className="size-14 rounded" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{nowPlaying.title}</p>
              <p className="truncate text-sm text-muted-foreground">{nowPlaying.artist}</p>
              {/* biome-ignore lint/a11y/useMediaCaption: music playback; lyrics render as text in the panel below */}
              <audio
                ref={audioRef}
                src={nowPlaying.url}
                controls
                crossOrigin="anonymous"
                className="mt-2 w-full"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => stepQueue(1, true)}
              />
              <div className="mt-1 flex items-center gap-3">
                <button
                  type="button"
                  aria-label={t('music.previous')}
                  onClick={() => stepQueue(-1)}
                >
                  <SkipBack className="size-4" />
                </button>
                <button type="button" aria-label={t('music.next')} onClick={() => stepQueue(1)}>
                  <SkipForward className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={t('music.shuffle')}
                  aria-pressed={queue.shuffle}
                  className={queue.shuffle ? 'text-primary' : 'text-muted-foreground'}
                  onClick={() => setQueue({ ...queue, shuffle: !queue.shuffle })}
                >
                  <Shuffle className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={t('music.repeat')}
                  aria-pressed={queue.repeat !== 'off'}
                  className={queue.repeat !== 'off' ? 'text-primary' : 'text-muted-foreground'}
                  onClick={() =>
                    setQueue({
                      ...queue,
                      repeat:
                        queue.repeat === 'off' ? 'all' : queue.repeat === 'all' ? 'one' : 'off',
                    })
                  }
                >
                  {queue.repeat === 'one' ? (
                    <Repeat1 className="size-4" />
                  ) : (
                    <Repeat className="size-4" />
                  )}
                </button>
                {queue.contextLabel && (
                  <span className="text-xs text-muted-foreground">
                    {queue.contextLabel} · {queue.currentIndex + 1}/{queue.items.length}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {view === 'queue' && (
          <MusicQueueView
            queue={queue}
            onQueueChange={setQueue}
            onPlayItem={(index, item) => {
              setQueue({ ...queue, currentIndex: index });
              playQueueItem(item);
            }}
            onSaveAsPlaylist={() =>
              createPlaylist.mutate(
                {
                  name: queue.contextLabel || t('music.queue'),
                  trackIds: queue.items
                    .map((item) => item.trackId)
                    .filter((id): id is number => id != null),
                },
                {
                  onSuccess: () => {
                    toast.add({ type: 'success', title: t('music.savedAsPlaylist') });
                    void invalidatePlaylists();
                  },
                },
              )
            }
            onBrowse={() => setView('browse')}
          />
        )}

        {activePlaylist && (
          <MusicPlaylistView
            name={activePlaylist.name}
            trackIds={activePlaylistIds}
            tracks={activePlaylistTracks}
            onPlay={(index) =>
              playContext(activePlaylistTracks.map(queueItemFor), index, activePlaylist.name)
            }
            onRename={() => {
              const name = window.prompt(t('music.renamePlaylist'), activePlaylist.name);
              if (name?.trim())
                renamePlaylist.mutate(
                  { id: activePlaylist.id, name: name.trim() },
                  { onSuccess: () => void invalidatePlaylists() },
                );
            }}
            onDuplicate={() =>
              duplicatePlaylist.mutate(
                { id: activePlaylist.id },
                { onSuccess: () => void invalidatePlaylists() },
              )
            }
            onDelete={() =>
              deletePlaylist.mutate(
                { id: activePlaylist.id },
                {
                  onSuccess: () => {
                    setView('browse');
                    void invalidatePlaylists();
                  },
                },
              )
            }
            onSetTracks={(trackIds) =>
              setPlaylistTracks.mutate(
                { id: activePlaylist.id, trackIds },
                { onSuccess: () => void invalidatePlaylists() },
              )
            }
            onBrowse={() => setView('browse')}
          />
        )}

        {view === 'browse' && catalogue.isFetching && (
          <p className="text-sm text-muted-foreground">Searching catalogue…</p>
        )}
        {view === 'browse' &&
          submitted &&
          catalogue.data?.length === 0 &&
          !catalogue.isFetching && (
            <p className="text-sm text-muted-foreground">No catalogue results for “{submitted}”.</p>
          )}
        <div className="flex flex-col gap-1">
          {view === 'browse' &&
            (catalogue.data ?? []).map((track) => (
              <div
                key={track.isrc ?? `${track.title}|${track.artist}`}
                className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
              >
                {track.artworkUrl ? (
                  <img src={track.artworkUrl} alt="" className="size-10 rounded" loading="lazy" />
                ) : (
                  <Disc3 className="size-10 shrink-0 text-muted-foreground" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{track.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {track.artist}
                    {track.album ? ` · ${track.album}` : ''} · {formatDuration(track.durationMs)} ·{' '}
                    {track.providers.join(', ')}
                  </p>
                </div>
                {track.previewUrl && (
                  <button
                    type="button"
                    aria-label="Play preview"
                    onClick={() =>
                      play({
                        title: track.title,
                        artist: track.artist,
                        artworkUrl: track.artworkUrl,
                        url: track.previewUrl ?? '',
                      })
                    }
                  >
                    <Play className="size-4" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Lyrics"
                  className="text-xs underline"
                  onClick={() => setLyricsFor({ artist: track.artist, title: track.title })}
                >
                  Lyrics
                </button>
                <button
                  type="button"
                  aria-label="Match on YouTube"
                  onClick={() => setYoutubeFor({ artist: track.artist, title: track.title })}
                >
                  <MonitorPlay className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={t('music.addToQueue')}
                  onClick={() =>
                    enqueue(
                      {
                        trackId: null,
                        title: track.title,
                        artist: track.artist,
                        artworkUrl: track.artworkUrl,
                        url: track.previewUrl,
                        durationMs: track.durationMs,
                      },
                      false,
                    )
                  }
                >
                  <ListPlus className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label="Add to library"
                  onClick={() =>
                    addToLibrary.mutate(
                      {
                        title: track.title,
                        artist: track.artist,
                        album: track.album,
                        durationMs: track.durationMs,
                        isrc: track.isrc,
                        artworkUrl: track.artworkUrl,
                        previewUrl: track.previewUrl,
                        externalRefs: track.externalRefs,
                      },
                      {
                        onSuccess: () => {
                          toast.add({ type: 'success', title: 'Added' });
                          void invalidateLibrary();
                        },
                      },
                    )
                  }
                >
                  <Plus className="size-4" />
                </button>
              </div>
            ))}
        </div>

        {youtubeFor && (
          <section className="mt-4 rounded-lg border p-3">
            <p className="mb-2 text-sm font-medium">
              YouTube matches — {youtubeFor.artist} · {youtubeFor.title}
            </p>
            {youtube.isFetching && <p className="text-sm text-muted-foreground">Matching…</p>}
            {youtube.error && <p className="text-sm text-destructive">{youtube.error.message}</p>}
            {(youtube.data ?? []).map((candidate) => (
              <div key={candidate.id} className="flex items-center gap-2 py-1 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {candidate.title}{' '}
                  <span className="text-muted-foreground">
                    ({candidate.channel}, score {candidate.score})
                  </span>
                </span>
                <a href={candidate.url} target="_blank" rel="noreferrer" className="underline">
                  Open
                </a>
                <button type="button" className="underline" onClick={() => setLink(candidate.url)}>
                  Import
                </button>
              </div>
            ))}
          </section>
        )}

        {lyricsFor && (
          <section className="mt-4 rounded-lg border p-3">
            <p className="mb-2 text-sm font-medium">
              Lyrics — {lyricsFor.artist} · {lyricsFor.title}
            </p>
            {lyrics.isFetching && <p className="text-sm text-muted-foreground">Fetching lyrics…</p>}
            {lyrics.data?.plain ? (
              <pre className="whitespace-pre-wrap font-sans text-sm">{lyrics.data.plain}</pre>
            ) : (
              !lyrics.isFetching && (
                <p className="text-sm text-muted-foreground">No lyrics found on LRCLIB.</p>
              )
            )}
          </section>
        )}
      </main>
    </div>
  );
}

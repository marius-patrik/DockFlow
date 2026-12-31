/** Music panel queue, playlist, browse and lyrics views (split from ../MusicPanel.tsx). */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { filterExplicit } from '@dockflow/lib/filter-explicit';
import { promptText } from '@dockflow/lib/prompt/prompt-text';
import { endpointMediaUrl } from '@dockflow/lib/remote-servers/endpoint-media-url';
import {
  MusicPlaylistView,
  MusicQueueView,
} from '@dockflow/plugin-music/components/music/music-queue-playlist-views';
import { MusicSmartPlaylistBuilder } from '@dockflow/plugin-music/components/music/music-smart-playlist-builder';
import {
  activeLyricIndex,
  parseSyncedLyrics,
} from '@dockflow/plugin-music/functions/music-library';

import { parseSmartPlaylistRules } from '@dockflow/plugin-music/functions/music-smart-playlist';
import { Disc3, ListPlus, MonitorPlay, Play, Plus, Sparkles } from 'lucide-react';
import { formatDuration } from './format-duration';
import type { MusicPanelContext } from './use-music-panel';

export function MusicPanelViews({ ctx }: { ctx: MusicPanelContext }) {
  const {
    t,
    submitted,
    setLink,
    lyricsFor,
    setLyricsFor,
    youtubeFor,
    setYoutubeFor,
    audioRef,
    queue,
    setQueue,
    view,
    setView,
    positionMs,
    smartBuilder,
    setSmartBuilder,
    musicSettings,
    catalogue,
    lyrics,
    youtube,
    addToLibrary,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    duplicatePlaylist,
    setPlaylistTracks,
    exportPlaylist,
    createSmartPlaylist,
    updateSmartRules,
    previewSmart,
    snapshotSmart,
    invalidatePlaylists,
    invalidateLibrary,
    play,
    queueItemFor,
    playQueueItem,
    playContext,
    enqueue,
    downloadExport,
    activePlaylist,
    activePlaylistIds,
    activePlaylistTracks,
  } = ctx;

  return (
    <>
      {view === 'queue' && (
        <MusicQueueView
          queue={queue}
          positionMs={positionMs}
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
                  fireAndForget('invalidate music playlists queries', invalidatePlaylists());
                },
              },
            )
          }
          onBrowse={() => setView('browse')}
        />
      )}

      {smartBuilder != null && (
        <MusicSmartPlaylistBuilder
          key={String(smartBuilder)}
          initialName={typeof smartBuilder === 'number' ? (activePlaylist?.name ?? '') : ''}
          initialRules={
            typeof smartBuilder === 'number'
              ? (parseSmartPlaylistRules(activePlaylist?.rules) ?? undefined)
              : undefined
          }
          onPreview={async (rules) => (await previewSmart.mutateAsync({ rules })).count}
          onCancel={() => setSmartBuilder(null)}
          onSave={(name, rules) => {
            if (typeof smartBuilder === 'number') {
              updateSmartRules.mutate(
                { id: smartBuilder, rules },
                {
                  onSuccess: () => {
                    setSmartBuilder(null);
                    fireAndForget('invalidate music playlists queries', invalidatePlaylists());
                  },
                },
              );
            } else {
              createSmartPlaylist.mutate(
                { name, rules },
                {
                  onSuccess: (row) => {
                    setSmartBuilder(null);
                    if (row.id !== undefined) setView(row.id);
                    fireAndForget('invalidate music playlists queries', invalidatePlaylists());
                  },
                },
              );
            }
          }}
        />
      )}

      {activePlaylist?.kind === 'smart' && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Sparkles className="size-4" />
          <span>{t('music.smartLive')}</span>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="text-xs underline"
            onClick={() => setSmartBuilder(activePlaylist.id)}
          >
            {t('music.smartEditRules')}
          </Button>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="text-xs underline"
            onClick={() =>
              snapshotSmart.mutate(
                { id: activePlaylist.id },
                { onSuccess: () => void invalidatePlaylists() },
              )
            }
          >
            {t('music.smartSnapshot')}
          </Button>
        </div>
      )}

      {activePlaylist && (
        <MusicPlaylistView
          name={activePlaylist.name}
          trackIds={activePlaylistIds}
          tracks={activePlaylistTracks}
          onPlay={(index) =>
            playContext(
              activePlaylistTracks.map(queueItemFor),
              index,
              activePlaylist.name,
              'playlist',
            )
          }
          onRename={async () => {
            const name = await promptText({
              title: t('music.renamePlaylist'),
              initialValue: activePlaylist.name,
            });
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
                  fireAndForget('invalidate music playlists queries', invalidatePlaylists());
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

      {activePlaylist && (
        <div className="mb-4 flex gap-2">
          {(['m3u8', 'csv', 'json'] as const).map((format) => (
            <Button
              variant="outline"
              size="sm"
              key={format}
              type="button"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
              onClick={() =>
                exportPlaylist.mutate(
                  { id: activePlaylist.id, format },
                  { onSuccess: (data) => downloadExport(data.filename, data.content) },
                )
              }
            >
              {t('music.exportPlaylist')} .{format}
            </Button>
          ))}
        </div>
      )}

      {view === 'browse' && catalogue.isFetching && (
        <p className="text-sm text-muted-foreground">Searching catalogue…</p>
      )}
      {view === 'browse' && submitted && catalogue.data?.length === 0 && !catalogue.isFetching && (
        <p className="text-sm text-muted-foreground">No catalogue results for “{submitted}”.</p>
      )}
      <div className="flex flex-col gap-1">
        {view === 'browse' &&
          filterExplicit(catalogue.data ?? [], musicSettings.explicitFilter).map((track) => (
            <div
              key={track.isrc ?? `${track.title}|${track.artist}`}
              className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
            >
              {track.artworkUrl ? (
                <img
                  src={endpointMediaUrl(track.artworkUrl)}
                  alt=""
                  className="size-10 rounded"
                  loading="lazy"
                />
              ) : (
                <Disc3 className="size-10 shrink-0 text-muted-foreground" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {track.title}
                  {track.explicitness && (
                    <span className="ms-2 rounded border px-1 text-mini uppercase text-muted-foreground">
                      {track.explicitness === 'explicit'
                        ? t('music.enrichExplicit')
                        : t('music.enrichClean')}
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {track.artist}
                  {track.album ? ` · ${track.album}` : ''} · {formatDuration(track.durationMs)} ·{' '}
                  {track.providers.join(', ')}
                </p>
              </div>
              {track.previewUrl && (
                <Button
                  variant="ghost"
                  size="default"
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
                </Button>
              )}
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label="Lyrics"
                className="text-xs underline"
                onClick={() => setLyricsFor({ artist: track.artist, title: track.title })}
              >
                Lyrics
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label="Match on YouTube"
                onClick={() => setYoutubeFor({ artist: track.artist, title: track.title })}
              >
                <MonitorPlay className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="default"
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
              </Button>
              <Button
                variant="ghost"
                size="default"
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
                        toast.successCopy({ done: t('music.addedToLibrary'), detail: track.title });
                        fireAndForget('invalidate music library queries', invalidateLibrary());
                      },
                    },
                  )
                }
              >
                <Plus className="size-4" />
              </Button>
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
              <Button
                variant="plain"
                size="none"
                type="button"
                className="underline"
                onClick={() => setLink(candidate.url)}
              >
                Import
              </Button>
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
          {lyrics.data?.synced ? (
            <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
              {parseSyncedLyrics(lyrics.data.synced).map((line, index, lines) => (
                <Button
                  variant="plain"
                  size="none"
                  key={`${line.atMs}-${line.text}`}
                  type="button"
                  className={`text-start text-sm ${index === activeLyricIndex(lines, positionMs) ? 'font-semibold text-primary' : 'text-muted-foreground'}`}
                  onClick={() => {
                    if (audioRef.current) audioRef.current.currentTime = line.atMs / 1000;
                  }}
                >
                  {line.text || '♪'}
                </Button>
              ))}
            </div>
          ) : lyrics.data?.plain ? (
            <pre className="whitespace-pre-wrap font-sans text-sm">{lyrics.data.plain}</pre>
          ) : (
            !lyrics.isFetching && (
              <p className="text-sm text-muted-foreground">No lyrics found on LRCLIB.</p>
            )
          )}
        </section>
      )}
    </>
  );
}

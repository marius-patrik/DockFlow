import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { activeCueIndex } from '@dockflow/lib/active-cue-index';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { episodeResumeSec } from '@dockflow/lib/episode-resume-sec';
import { fetchAllKeysetPages } from '@dockflow/lib/fetch-all-keyset-pages';
import { parseAccessibilityPrefs } from '@dockflow/lib/parse-accessibility-prefs';
import { endpointMediaUrl } from '@dockflow/lib/remote-servers/endpoint-media-url';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  Captions,
  Check,
  Download,
  Play,
  Plus,
  Podcast,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchAllKeysetPages } from '../../../../packages/lib/src/fetch-all-keyset-pages';
import { getMusicHost } from '../music-host/get-music-host';
import { MusicPodcastDepthSection } from './music-podcast-depth-view';

export interface PlayableEpisode {
  episodeId: number;
  title: string;
  podcastTitle: string;
  artworkUrl: string | null;
  resumeSec: number;
}

function formatClock(totalSec: number | null | undefined): string {
  if (!totalSec) return '';
  const sec = Math.round(totalSec);
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function downloadText(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/x-opml;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function MusicPodcastView({
  onPlayEpisode,
  nowPlayingEpisodeId,
  currentPositionSec,
  onSeekCurrent,
}: {
  onPlayEpisode: (episode: PlayableEpisode) => void;
  nowPlayingEpisodeId: number | null;
  currentPositionSec: number;
  onSeekCurrent: (sec: number) => void;
}) {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const client = { music: getMusicHost().useMusicClient() };
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filter, setFilter] = useState<'all' | 'unplayed' | 'in-progress'>('all');
  const [feedUrl, setFeedUrl] = useState('');
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [bookmarkNote, setBookmarkNote] = useState('');
  const [captionsFor, setCaptionsFor] = useState<number | null>(null);
  const captionsEnabled = parseAccessibilityPrefs(
    readScopedMirror('dockflow.music.accessibility'),
  ).captionsEnabled;
  const captions = useQuery({
    ...trpc.music.episodeCaptions.queryOptions({ episodeId: captionsFor ?? 0 }),
    enabled: captionsFor !== null,
  });
  const opmlRef = useRef<HTMLInputElement | null>(null);

  const subscriptions = useQuery({
    queryKey: trpc.music.podcastSubscriptions.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.podcastSubscriptions.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const episodes = useQuery({
    queryKey: trpc.music.podcastEpisodes.queryKey({ podcastId: selectedId ?? 0, filter }),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.podcastEpisodes.query({
          podcastId: selectedId ?? 0,
          filter,
          limit: 200,
          ...(cursor ? { cursor } : {}),
        }),
      ),
    enabled: selectedId !== null,
  });
  const directory = useQuery({
    ...trpc.music.podcastSearch.queryOptions({ query: submittedSearch, limit: 25 }),
    enabled: submittedSearch.length > 0,
  });
  const bookmarks = useQuery({
    queryKey: trpc.music.podcastBookmarks.queryKey({}),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.podcastBookmarks.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
  });

  const subscribe = useMutation(trpc.music.podcastSubscribe.mutationOptions());
  const refresh = useMutation(trpc.music.podcastRefresh.mutationOptions());
  const refreshAll = useMutation(trpc.music.podcastRefreshAll.mutationOptions());
  const unsubscribe = useMutation(trpc.music.podcastUnsubscribe.mutationOptions());
  const markPlayed = useMutation(trpc.music.podcastMarkPlayed.mutationOptions());
  const addBookmark = useMutation(trpc.music.podcastAddBookmark.mutationOptions());
  const deleteBookmark = useMutation(trpc.music.podcastDeleteBookmark.mutationOptions());
  const exportOpml = useMutation(trpc.music.podcastExportOpml.mutationOptions());
  const importOpml = useMutation(trpc.music.podcastImportOpml.mutationOptions());

  const onError = (error: { message: string }) =>
    toast.add({ type: 'error', title: error.message });
  const invalidate = () => {
    fireAndForget(
      'invalidate music podcast subscriptions queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.podcastSubscriptions.queryKey() }),
    );
    fireAndForget(
      'invalidate music podcast episodes queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.podcastEpisodes.queryKey() }),
    );
    fireAndForget(
      'invalidate music podcast bookmarks queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.podcastBookmarks.queryKey() }),
    );
  };
  const selected = (subscriptions.data ?? []).find((podcast) => podcast.id === selectedId);
  const subscribedFeeds = new Set((subscriptions.data ?? []).map((podcast) => podcast.feedUrl));
  const inputClass = 'min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm';

  const doSubscribe = (url: string) =>
    subscribe.mutate(
      { feedUrl: url },
      {
        onSuccess: (data) => {
          invalidate();
          if (data.podcast) setSelectedId(data.podcast.id);
          toast.add({ type: 'success', title: data.podcast?.title ?? url });
        },
        onError,
      },
    );

  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h2 className="flex flex-1 items-center gap-2 font-medium">
            <Podcast className="size-4" /> {t('music.podcastSubscriptions')}
          </h2>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
            disabled={refreshAll.isPending || !(subscriptions.data ?? []).length}
            onClick={() =>
              refreshAll.mutate(undefined, {
                onSuccess: (data) => {
                  invalidate();
                  toast.add({
                    type: 'success',
                    title: `${data.added} ${t('music.podcastNewEpisodes')}`,
                  });
                },
                onError,
              })
            }
          >
            <RefreshCw className="size-4" /> {t('music.podcastRefreshAll')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
            disabled={!(subscriptions.data ?? []).length}
            onClick={() =>
              exportOpml.mutate(undefined, {
                onSuccess: (data) => downloadText(data.filename, data.content),
                onError,
              })
            }
          >
            <Download className="size-4" /> {t('music.podcastExportOpml')}
          </Button>
          <input
            ref={opmlRef}
            type="file"
            accept=".opml,.xml,text/xml"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              fireAndForget(
                'read music podcast opml file',
                file.text().then((content) =>
                  importOpml.mutate(
                    { content },
                    {
                      onSuccess: (data) => {
                        invalidate();
                        toast.add({
                          type: 'success',
                          title: `${data.imported}/${data.total} ${t('music.podcastSubscriptions')}`,
                        });
                      },
                      onError,
                    },
                  ),
                ),
              );
            }}
          />
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
            onClick={() => opmlRef.current?.click()}
          >
            <Upload className="size-4" /> {t('music.podcastImportOpml')}
          </Button>
        </div>
        {(subscriptions.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('music.podcastEmpty')}</p>
        ) : (
          <ul className="flex flex-col">
            {(subscriptions.data ?? []).map((podcast) => (
              <li
                key={podcast.id}
                data-highlight-active={selectedId === podcast.id || undefined}
                className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
              >
                {podcast.artworkUrl ? (
                  <img
                    src={endpointMediaUrl(podcast.artworkUrl)}
                    alt=""
                    className="size-10 shrink-0 rounded object-cover"
                  />
                ) : (
                  <span className="flex size-10 shrink-0 items-center justify-center rounded bg-muted">
                    <Podcast className="size-4" />
                  </span>
                )}
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="min-w-0 flex-1 text-start"
                  onClick={() => setSelectedId(selectedId === podcast.id ? null : podcast.id)}
                >
                  <span className="block truncate text-sm font-medium">{podcast.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[
                      podcast.author,
                      `${podcast.episodeCount} ${t('music.podcastEpisodes')}`,
                      podcast.unplayedCount
                        ? `${podcast.unplayedCount} ${t('music.podcastUnplayed')}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </Button>
                {podcast.unplayedCount > 0 && (
                  <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
                    {podcast.unplayedCount}
                  </span>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 disabled:opacity-50"
                  aria-label={t('music.podcastRefresh')}
                  disabled={refresh.isPending}
                  onClick={() =>
                    refresh.mutate({ id: podcast.id }, { onSuccess: () => invalidate(), onError })
                  }
                >
                  <RefreshCw className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label={t('music.removeSubscription')}
                  onClick={() =>
                    unsubscribe.mutate(
                      { id: podcast.id },
                      {
                        onSuccess: () => {
                          if (selectedId === podcast.id) setSelectedId(null);
                          invalidate();
                        },
                        onError,
                      },
                    )
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {selected && (
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 flex-1 truncate font-medium">{selected.title}</h3>
            {(['all', 'unplayed', 'in-progress'] as const).map((value) => (
              <Button
                variant="outline"
                size="sm"
                key={value}
                type="button"
                aria-pressed={filter === value}
                data-highlight-active={filter === value || undefined}
                className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
                onClick={() => setFilter(value)}
              >
                {t(
                  value === 'all'
                    ? 'music.podcastAll'
                    : value === 'unplayed'
                      ? 'music.podcastUnplayed'
                      : 'music.podcastInProgress',
                )}
              </Button>
            ))}
          </div>
          {selected.description && (
            <p className="mb-3 line-clamp-3 text-sm text-muted-foreground">
              {selected.description}
            </p>
          )}
          {episodes.isFetching ? (
            <p className="text-sm text-muted-foreground">{t('music.buffering')}…</p>
          ) : (episodes.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('music.podcastNoResults')}</p>
          ) : (
            <ul className="flex flex-col">
              {(episodes.data ?? []).map((episode) => (
                <li
                  key={episode.id}
                  className="flex items-start gap-3 rounded-md px-2 py-2 hover:bg-muted"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    className="mt-0.5 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label={`${t('music.playAll')}: ${episode.title}`}
                    onClick={() =>
                      onPlayEpisode({
                        episodeId: episode.id,
                        title: episode.title,
                        podcastTitle: selected.title,
                        artworkUrl: selected.artworkUrl || null,
                        resumeSec: episodeResumeSec(episode.positionSec, episode.durationSec),
                      })
                    }
                  >
                    <Play className="size-4" />
                  </Button>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block truncate text-sm font-medium ${episode.state === 'played' ? 'text-muted-foreground' : ''}`}
                    >
                      {episode.title}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {[
                        episode.publishedAt
                          ? new Date(episode.publishedAt).toLocaleDateString(
                              getAccountLocale().locale,
                              { timeZone: getAccountLocale().timeZone },
                            )
                          : '',
                        formatClock(episode.durationSec),
                        episode.state === 'in-progress'
                          ? `${t('music.podcastResume')} ${formatClock(episode.positionSec)}`
                          : episode.state === 'played'
                            ? t('music.podcastPlayed')
                            : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {episode.description && (
                      <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
                        {episode.description}
                      </span>
                    )}
                    {episode.durationSec ? (
                      <span className="mt-1 block h-1 overflow-hidden rounded bg-muted">
                        <span
                          className="block h-full bg-primary"
                          style={{
                            width: `${Math.min(100, (episode.positionSec / episode.durationSec) * 100)}%`,
                          }}
                        />
                      </span>
                    ) : null}
                  </span>
                  {captionsEnabled && episode.transcriptUrl ? (
                    <Button
                      variant="outline"
                      size="sm"
                      type="button"
                      className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label={t('music.a11yCaptionsToggle')}
                      aria-pressed={captionsFor === episode.id}
                      onClick={() => setCaptionsFor(captionsFor === episode.id ? null : episode.id)}
                    >
                      <Captions
                        className={`size-4 ${captionsFor === episode.id ? 'text-primary' : 'text-muted-foreground'}`}
                      />
                    </Button>
                  ) : null}
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label={
                      episode.state === 'played'
                        ? t('music.podcastMarkUnplayed')
                        : t('music.podcastMarkPlayed')
                    }
                    aria-pressed={episode.state === 'played'}
                    onClick={() =>
                      markPlayed.mutate(
                        { episodeId: episode.id, played: episode.state !== 'played' },
                        { onSuccess: () => invalidate(), onError },
                      )
                    }
                  >
                    <Check
                      className={`size-4 ${episode.state === 'played' ? 'text-primary' : 'text-muted-foreground'}`}
                    />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {captionsFor !== null && (
            <div className="mt-3 max-h-72 overflow-y-auto rounded-md border p-3" aria-live="off">
              {captions.isFetching ? (
                <p className="text-sm text-muted-foreground">{t('music.a11yCaptionsLoading')}</p>
              ) : captions.isError ? (
                <p className="text-sm text-muted-foreground">{t('music.a11yCaptionsNone')}</p>
              ) : (
                <ol className="flex flex-col gap-1">
                  {withContentKeys(
                    captions.data?.cues ?? [],
                    (cue) => `${cue.startSec}:${cue.text}`,
                  ).map(({ key, item: cue }, index) => {
                    const active =
                      captionsFor === nowPlayingEpisodeId &&
                      index === activeCueIndex(captions.data?.cues ?? [], currentPositionSec);
                    return (
                      <li key={key}>
                        <Button
                          variant="row"
                          size="sm"
                          type="button"
                          aria-current={active || undefined}
                          className={`w-full rounded px-2 py-1 text-start text-sm ${active ? 'bg-(--highlight-fill) font-medium' : 'text-muted-foreground'}`}
                          onClick={() => {
                            if (captionsFor === nowPlayingEpisodeId) {
                              onSeekCurrent(cue.startSec);
                            } else {
                              const episode = (episodes.data ?? []).find(
                                (item) => item.id === captionsFor,
                              );
                              if (episode && selected)
                                onPlayEpisode({
                                  episodeId: episode.id,
                                  title: episode.title,
                                  podcastTitle: selected.title,
                                  artworkUrl: selected.artworkUrl || null,
                                  resumeSec: cue.startSec,
                                });
                            }
                          }}
                        >
                          <span className="me-2 text-xs tabular-nums">
                            {formatClock(cue.startSec)}
                          </span>
                          {cue.speaker ? `${cue.speaker}: ` : ''}
                          {cue.text}
                        </Button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}
        </div>
      )}

      {(bookmarks.data ?? []).length > 0 || nowPlayingEpisodeId !== null ? (
        <div>
          <h3 className="mb-2 flex items-center gap-2 font-medium">
            <Bookmark className="size-4" /> {t('music.podcastBookmarks')}
          </h3>
          {nowPlayingEpisodeId !== null && (
            <form
              className="mb-2 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                addBookmark.mutate(
                  {
                    episodeId: nowPlayingEpisodeId,
                    positionSec: currentPositionSec,
                    note: bookmarkNote.trim(),
                  },
                  {
                    onSuccess: () => {
                      setBookmarkNote('');
                      invalidate();
                    },
                    onError,
                  },
                );
              }}
            >
              <input
                value={bookmarkNote}
                onChange={(event) => setBookmarkNote(event.target.value)}
                placeholder={t('music.podcastBookmarkNote')}
                aria-label={t('music.podcastBookmarkNote')}
                className={inputClass}
              />
              <Button
                variant="outline"
                size="sm"
                type="submit"
                className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
              >
                <Bookmark className="size-4" /> {formatClock(currentPositionSec)}
              </Button>
            </form>
          )}
          <ul className="flex flex-col">
            {(bookmarks.data ?? []).map((bookmark) => (
              <li
                key={bookmark.id}
                className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
              >
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="min-w-0 flex-1 text-start"
                  onClick={() => {
                    if (bookmark.episodeId === nowPlayingEpisodeId) {
                      onSeekCurrent(bookmark.positionSec);
                    } else {
                      const podcast = (subscriptions.data ?? []).find(
                        (row) => row.id === bookmark.podcastId,
                      );
                      onPlayEpisode({
                        episodeId: bookmark.episodeId,
                        title: bookmark.episodeTitle,
                        podcastTitle: podcast?.title ?? '',
                        artworkUrl: podcast?.artworkUrl || null,
                        resumeSec: bookmark.positionSec,
                      });
                    }
                  }}
                >
                  <span className="block truncate text-sm">
                    {formatClock(bookmark.positionSec)} · {bookmark.episodeTitle}
                  </span>
                  {bookmark.note && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {bookmark.note}
                    </span>
                  )}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label={t('music.removeBookmark')}
                  onClick={() =>
                    deleteBookmark.mutate(
                      { id: bookmark.id },
                      { onSuccess: () => invalidate(), onError },
                    )
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <form
        className="rounded-md border p-3"
        onSubmit={(event) => {
          event.preventDefault();
          setSubmittedSearch(search.trim());
        }}
      >
        <p className="mb-2 text-sm font-medium">{t('music.podcastDirectory')}</p>
        <div className="flex gap-2">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('music.podcastSearch')}
            aria-label={t('music.podcastSearch')}
            className={inputClass}
            required
          />
          <Button
            variant="outline"
            size="sm"
            type="submit"
            className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
          >
            <Search className="size-4" /> {t('music.radioSearch')}
          </Button>
        </div>
        {submittedSearch && (
          <div className="mt-3">
            {directory.isFetching ? (
              <p className="text-sm text-muted-foreground">{t('music.buffering')}…</p>
            ) : directory.isError ? (
              <p className="text-sm text-destructive">{directory.error.message}</p>
            ) : (directory.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('music.podcastNoResults')}</p>
            ) : (
              <ul className="flex flex-col">
                {(directory.data ?? []).map((result) => (
                  <li
                    key={result.feedUrl}
                    className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
                  >
                    {result.artworkUrl ? (
                      <img
                        src={endpointMediaUrl(result.artworkUrl)}
                        alt=""
                        className="size-10 shrink-0 rounded object-cover"
                      />
                    ) : (
                      <span className="flex size-10 shrink-0 items-center justify-center rounded bg-muted">
                        <Podcast className="size-4" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{result.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[
                          result.author,
                          result.genre,
                          result.episodeCount
                            ? `${result.episodeCount} ${t('music.podcastEpisodes')}`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      type="button"
                      className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
                      disabled={subscribe.isPending || subscribedFeeds.has(result.feedUrl)}
                      onClick={() => doSubscribe(result.feedUrl)}
                    >
                      <Plus className="size-4" /> {t('music.podcastSubscribe')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </form>

      <MusicPodcastDepthSection
        episodes={(episodes.data ?? []).map((episode) => ({
          id: String(episode.id),
          title: episode.title,
          publishedAt: episode.publishedAt ? new Date(episode.publishedAt).toISOString() : null,
          played: episode.played,
          downloaded: false,
          bookmarked: (bookmarks.data ?? []).some((b) => b.episodeId === episode.id),
          durationSec: episode.durationSec,
          positionSec: episode.positionSec,
        }))}
        onSeek={onSeekCurrent}
      />

      <form
        className="rounded-md border p-3"
        onSubmit={(event) => {
          event.preventDefault();
          doSubscribe(feedUrl.trim());
          setFeedUrl('');
        }}
      >
        <p className="mb-2 text-sm font-medium">{t('music.podcastSubscribe')}</p>
        <div className="flex gap-2">
          <input
            value={feedUrl}
            onChange={(event) => setFeedUrl(event.target.value)}
            placeholder={t('music.podcastFeedUrl')}
            aria-label={t('music.podcastFeedUrl')}
            className={inputClass}
            required
          />
          <Button
            variant="outline"
            size="sm"
            type="submit"
            disabled={subscribe.isPending}
            className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
          >
            <Plus className="size-4" /> {t('music.podcastSubscribe')}
          </Button>
        </div>
      </form>
    </div>
  );
}

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { endpointMediaUrl } from '@dockflow/lib/remote-servers/endpoint-media-url';
import {
  downloadEligibility,
  linkOutSearchUrl,
  parseRemoteSourcePrefs,
  REMOTE_SOURCES,
  type RemoteSourceId,
  type RemoteTrack,
} from '@dockflow/plugin-music/functions/music-remote-sources';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ExternalLink, Globe, Play } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getMusicHost } from '../music-host/get-music-host';
export interface PlayableRemoteTrack {
  title: string;
  artist: string;
  album: string;
  artworkUrl: string | null;
  url: string;
}

const PREFS_KEY = 'dockflow.music.remoteSources';

function formatDuration(sec: number | null): string {
  if (!sec) return '';
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/**
 * Free & legal remote sources (slice 33): unified search across
 * Internet Archive / Jamendo / Audius with source + licence badges,
 * local library matches alongside, browse, per-source enable/disable
 * with attribution, licence-permitted download to library, and
 * Bandcamp/SoundCloud/Free Music Archive link-outs.
 */
export function MusicRemoteSourcesView({
  onPlayRemote,
  onPlayLocal,
}: {
  onPlayRemote: (track: PlayableRemoteTrack) => void;
  onPlayLocal: (trackId: number) => void;
}) {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [browseSource, setBrowseSource] = useState<RemoteSourceId>('internet-archive');
  const [collection, setCollection] = useState('netlabels');
  const [prefs, setPrefs] = useState(() => parseRemoteSourcePrefs(readScopedMirror(PREFS_KEY)));

  const catalogue = useQuery(trpc.music.remoteSources.queryOptions());
  const enabledCatalogue = REMOTE_SOURCES.filter(
    (source) => source.kind === 'catalogue' && prefs[source.id],
  ).map((source) => source.id);
  const search = useQuery({
    ...trpc.music.remoteSearch.queryOptions({
      query: submitted,
      sources: enabledCatalogue,
      limit: 20,
    }),
    enabled: submitted.length > 0 && enabledCatalogue.length > 0,
  });
  const local = useQuery({
    ...trpc.music.globalSearch.queryOptions({ query: submitted, types: ['track'], limit: 8 }),
    enabled: submitted.length > 0,
  });
  const browse = useQuery({
    ...trpc.music.remoteBrowse.queryOptions({ source: browseSource, collection, limit: 24 }),
    enabled: prefs[browseSource],
  });
  const client = { music: getMusicHost().useMusicClient() };
  const download = useMutation(trpc.music.remoteDownload.mutationOptions());

  const toggleSource = (id: RemoteSourceId) => {
    setPrefs((current) => {
      const next = { ...current, [id]: !current[id] };
      writeScopedMirror(PREFS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const playTrack = async (track: RemoteTrack) => {
    let playable = track;
    if (track.needsResolve || !track.streamUrl) {
      try {
        const resolved = await client.music.remoteResolve.query({
          source: track.source,
          externalId: track.externalId,
        });
        const first = resolved.tracks[0];
        if (!first?.streamUrl) throw new Error(t('music.remoteNoFile'));
        playable = first;
      } catch (error) {
        toast.add({
          type: 'error',
          title: error instanceof Error ? error.message : t('music.remoteNoFile'),
        });
        return;
      }
    }
    if (!playable.streamUrl) return;
    onPlayRemote({
      title: playable.title,
      artist: playable.artist,
      album: playable.album,
      artworkUrl: playable.artworkUrl,
      url: playable.streamUrl,
    });
  };

  const downloadTrack = (track: RemoteTrack) => {
    download.mutate(
      { source: track.source, externalId: track.externalId },
      {
        onSuccess: (result) => {
          toast.add({
            type: 'success',
            title: t('music.remoteDownloaded', { title: result.title }),
          });
          fireAndForget(
            'invalidate music library queries',
            queryClient.invalidateQueries({ queryKey: trpc.music.library.queryKey() }),
          );
        },
        onError: (error) => toast.add({ type: 'error', title: error.message }),
      },
    );
  };

  const trackRow = (track: RemoteTrack) => {
    const eligibility = downloadEligibility(track);
    const sourceName = REMOTE_SOURCES.find((source) => source.id === track.source)?.name;
    return (
      <li
        key={`${track.source}:${track.externalId}`}
        className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
      >
        {track.artworkUrl ? (
          <img
            src={endpointMediaUrl(track.artworkUrl)}
            alt=""
            className="size-9 shrink-0 rounded object-cover"
          />
        ) : (
          <span className="flex size-9 shrink-0 items-center justify-center rounded bg-muted">
            <Globe className="size-4" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{track.title}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {[track.artist, track.album, formatDuration(track.durationSec)]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <span className="mt-0.5 flex flex-wrap gap-1 text-caption">
            <span className="rounded bg-muted px-1.5 py-0.5">{sourceName}</span>
            {track.licenceBadge ? (
              track.licenceUrl ? (
                <a
                  className="rounded bg-muted px-1.5 py-0.5 underline"
                  href={track.licenceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {track.licenceBadge}
                </a>
              ) : (
                <span className="rounded bg-muted px-1.5 py-0.5">{track.licenceBadge}</span>
              )
            ) : (
              <span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground">
                {t('music.remoteLicenceUnknown')}
              </span>
            )}
            <span className="px-1 py-0.5 text-muted-foreground">{track.attribution}</span>
          </span>
        </span>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={`${t('music.play')}: ${track.title}`}
          onClick={() => void playTrack(track)}
        >
          <Play className="size-4" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 disabled:opacity-40"
          aria-label={t('music.remoteDownload')}
          disabled={!eligibility.allowed && !track.needsResolve}
          onClick={() => downloadTrack(track)}
        >
          <Download className="size-4" />
        </Button>
        <a
          className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={t('music.remoteOpenSource')}
          href={track.pageUrl}
          target="_blank"
          rel="noreferrer"
        >
          <ExternalLink className="size-4" />
        </a>
      </li>
    );
  };

  const localTracks = (local.data?.tracks ?? []).map((hit) => hit.track);

  return (
    <div className="flex flex-col gap-4 p-3">
      <p className="text-sm text-muted-foreground">{t('music.remoteHint')}</p>

      <section aria-label={t('music.remoteSources')}>
        <ul className="flex flex-col gap-1">
          {(catalogue.data?.sources ?? []).map((source) => (
            <li
              key={source.id}
              className="flex items-start gap-2 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Checkbox
                className="mt-1"
                checked={prefs[source.id]}
                onCheckedChange={() => toggleSource(source.id)}
                aria-label={source.name}
              />
              <span className="min-w-0 flex-1">
                <span className="text-sm font-medium">{source.name}</span>{' '}
                <span className="rounded bg-muted px-1.5 py-0.5 text-caption">
                  {source.status === 'needs-key'
                    ? t('music.remoteNeedsKey', { env: source.requiresEnv ?? '' })
                    : source.status === 'link-out'
                      ? t('music.remoteLinkOut')
                      : t('music.remoteReady')}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {source.licenceModel} — {source.attribution}
                </span>
              </span>
              {source.kind === 'link-out' && prefs[source.id] && (
                <a
                  className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
                  href={linkOutSearchUrl(source.id, submitted || query) ?? source.homepage}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('music.remoteSearchThere')}
                </a>
              )}
            </li>
          ))}
        </ul>
      </section>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(query.trim());
        }}
      >
        <Input
          className="min-w-0 flex-1 rounded-md border bg-transparent px-2 py-1.5 text-sm"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('music.remoteSearchPlaceholder')}
          aria-label={t('music.remoteSearchPlaceholder')}
        />
        <Button
          variant="plain"
          size="none"
          type="submit"
          className="rounded-md border px-3 py-1.5 text-sm"
        >
          {t('music.search')}
        </Button>
      </form>

      {submitted && (
        <section aria-label={t('music.remoteResults')}>
          {(search.data?.sources ?? [])
            .filter((entry) => entry.error)
            .map((entry) => (
              <p key={entry.source} className="text-xs text-muted-foreground">
                {REMOTE_SOURCES.find((source) => source.id === entry.source)?.name}: {entry.error}
              </p>
            ))}
          {localTracks.length > 0 && (
            <ul className="mb-2 flex flex-col">
              {localTracks.map((track) => (
                <li
                  key={track.id}
                  className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{track.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {track.artist}
                    </span>
                  </span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-caption">
                    {t('music.remoteLocal')}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label={`${t('music.play')}: ${track.title}`}
                    onClick={() => onPlayLocal(track.id)}
                  >
                    <Play className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {search.isFetching ? (
            <p className="text-sm text-muted-foreground">{t('music.buffering')}</p>
          ) : (search.data?.tracks.length ?? 0) === 0 ? (
            <p className="text-sm text-muted-foreground">{t('music.remoteNoResults')}</p>
          ) : (
            <ul className="flex flex-col">{search.data?.tracks.map(trackRow)}</ul>
          )}
        </section>
      )}

      <section aria-label={t('music.remoteBrowse')}>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{t('music.remoteBrowse')}</span>
          {(['internet-archive', 'audius', 'jamendo'] as RemoteSourceId[]).map((id) => (
            <Button
              variant="outline"
              size="sm"
              key={id}
              type="button"
              aria-pressed={browseSource === id}
              data-highlight-active={browseSource === id || undefined}
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
              onClick={() => setBrowseSource(id)}
            >
              {REMOTE_SOURCES.find((source) => source.id === id)?.name}
            </Button>
          ))}
          {browseSource === 'internet-archive' && (
            <ChoiceSelect
              className="rounded-md border bg-transparent px-2 py-1 text-xs"
              value={collection}
              onValueChange={(event) => setCollection(event)}
              aria-label={t('music.remoteCollection')}
            >
              {(catalogue.data?.archiveCollections ?? []).map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </ChoiceSelect>
          )}
        </div>
        {(browse.data?.sources ?? [])
          .filter((entry) => entry.error)
          .map((entry) => (
            <p key={entry.source} className="text-xs text-muted-foreground">
              {entry.error}
            </p>
          ))}
        {browse.isFetching ? (
          <p className="text-sm text-muted-foreground">{t('music.buffering')}</p>
        ) : (
          <ul className="flex flex-col">{(browse.data?.tracks ?? []).map(trackRow)}</ul>
        )}
      </section>
    </div>
  );
}

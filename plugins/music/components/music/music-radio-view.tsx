import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { fetchAllKeysetPages } from '@dockflow/lib/fetch-all-keyset-pages';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, Play, Plus, Radio, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getMusicHost } from '../music-host/get-music-host';

export interface PlayableStation {
  id: number;
  name: string;
  streamUrl: string;
  favicon: string;
  hls: boolean;
  codec: string;
  bitrate: number;
}

interface StationRow {
  key: string;
  name: string;
  meta: string;
  favicon: string;
  favourite?: boolean;
  onPlay: () => void;
  onFavourite?: () => void;
  onRemove?: () => void;
  onAdd?: () => void;
}

function StationList({ rows, empty }: { rows: StationRow[]; empty: string }) {
  const { t } = useTranslation();
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col">
      {rows.map((row) => (
        <li key={row.key} className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted">
          {row.favicon ? (
            <img src={row.favicon} alt="" className="size-8 shrink-0 rounded object-cover" />
          ) : (
            <span className="flex size-8 shrink-0 items-center justify-center rounded bg-muted">
              <Radio className="size-4" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{row.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{row.meta}</span>
          </span>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={`${t('music.playAll')}: ${row.name}`}
            onClick={row.onPlay}
          >
            <Play className="size-4" />
          </Button>
          {row.onAdd && (
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={t('music.radioAdd')}
              onClick={row.onAdd}
            >
              <Plus className="size-4" />
            </Button>
          )}
          {row.onFavourite && (
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={t('music.favourite')}
              aria-pressed={row.favourite}
              onClick={row.onFavourite}
            >
              <Heart className={`size-4 ${row.favourite ? 'fill-current' : ''}`} />
            </Button>
          )}
          {row.onRemove && (
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={t('music.removeStation')}
              onClick={row.onRemove}
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

function metaLine(parts: Array<string | number | undefined | null>): string {
  return parts.filter((part) => part !== '' && part != null && part !== 0).join(' · ');
}

export function MusicRadioView({
  onPlayStation,
  onPlayLocalIds,
  nowPlayingStationId,
}: {
  onPlayStation: (station: PlayableStation) => void;
  onPlayLocalIds?: (ids: number[]) => void;
  nowPlayingStationId: number | null;
}) {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const client = { music: getMusicHost().useMusicClient() };
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ name: '', country: '', tag: '', language: '' });
  const [submitted, setSubmitted] = useState<typeof filters | null>(null);
  const [custom, setCustom] = useState({ name: '', streamUrl: '' });

  const stations = useQuery({
    queryKey: trpc.music.radioStations.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.radioStations.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const directory = useQuery({
    ...trpc.music.radioSearch.queryOptions({ ...(submitted ?? filters), limit: 40 }),
    enabled: submitted !== null,
  });
  const nowPlaying = useQuery({
    ...trpc.music.radioNowPlaying.queryOptions({ id: nowPlayingStationId ?? 0 }),
    enabled: nowPlayingStationId !== null,
    refetchInterval: 30_000,
  });
  const addStation = useMutation(trpc.music.radioAddStation.mutationOptions());
  const toggleFavourite = useMutation(trpc.music.radioToggleFavourite.mutationOptions());
  const removeStation = useMutation(trpc.music.radioRemoveStation.mutationOptions());

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: trpc.music.radioStations.queryKey() });
  const onError = (error: { message: string }) =>
    toast.add({ type: 'error', title: error.message });

  const addAndMaybePlay = (input: Parameters<typeof addStation.mutate>[0], play: boolean) => {
    addStation.mutate(input, {
      onSuccess: (station) => {
        fireAndForget('invalidate music radio stations queries', invalidate());
        if (play) onPlayStation(station);
      },
      onError,
    });
  };

  const inputClass = 'min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm';

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="mb-2 flex items-center gap-2 font-medium">
          <Radio className="size-4" /> {t('music.radioStations')}
        </h2>
        {nowPlayingStationId !== null && nowPlaying.data?.title && (
          <p className="mb-2 text-sm text-muted-foreground">
            {t('music.radioLive')} · {t('music.radioNowPlaying')}:{' '}
            {[nowPlaying.data.artist, nowPlaying.data.title].filter(Boolean).join(' — ')}
            {nowPlaying.data.bitrate ? ` · ${nowPlaying.data.bitrate} kbps` : ''}
          </p>
        )}
        <StationList
          empty={t('music.radioEmpty')}
          rows={(stations.data ?? []).map((station) => ({
            key: `saved-${station.id}`,
            name: station.name,
            favicon: station.favicon,
            favourite: station.favourite,
            meta: metaLine([
              station.country,
              station.language,
              station.tags,
              station.codec,
              station.bitrate ? `${station.bitrate} kbps` : '',
              station.hls ? 'HLS' : '',
              station.playCount ? `${station.playCount} ${t('music.plays')}` : '',
            ]),
            onPlay: () => onPlayStation(station),
            onFavourite: () =>
              toggleFavourite.mutate(
                { id: station.id },
                { onSuccess: () => void invalidate(), onError },
              ),
            onRemove: () =>
              removeStation.mutate(
                { id: station.id },
                { onSuccess: () => void invalidate(), onError },
              ),
          }))}
        />
      </div>

      <SeededRadio onPlayLocalIds={onPlayLocalIds} />
      <form
        className="rounded-md border p-3"
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted({ ...filters });
        }}
      >
        <p className="mb-2 text-sm font-medium">{t('music.radioDirectory')}</p>
        <div className="flex flex-wrap gap-2">
          <Input
            value={filters.name}
            onChange={(event) => setFilters({ ...filters, name: event.target.value })}
            placeholder={t('music.radioName')}
            aria-label={t('music.radioName')}
            className={inputClass}
          />
          <Input
            value={filters.country}
            onChange={(event) => setFilters({ ...filters, country: event.target.value })}
            placeholder={t('music.radioCountry')}
            aria-label={t('music.radioCountry')}
            className={inputClass}
          />
          <Input
            value={filters.tag}
            onChange={(event) => setFilters({ ...filters, tag: event.target.value })}
            placeholder={t('music.radioGenre')}
            aria-label={t('music.radioGenre')}
            className={inputClass}
          />
          <Input
            value={filters.language}
            onChange={(event) => setFilters({ ...filters, language: event.target.value })}
            placeholder={t('music.radioLanguage')}
            aria-label={t('music.radioLanguage')}
            className={inputClass}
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
        {submitted !== null && (
          <div className="mt-3">
            {directory.isFetching ? (
              <p className="text-sm text-muted-foreground">{t('music.buffering')}…</p>
            ) : directory.isError ? (
              <p className="text-sm text-destructive">{directory.error.message}</p>
            ) : (
              <StationList
                empty={t('music.radioNoResults')}
                rows={(directory.data ?? []).map((station) => ({
                  key: `dir-${station.externalId || station.streamUrl}`,
                  name: station.name,
                  favicon: station.favicon,
                  meta: metaLine([
                    station.country,
                    station.language,
                    station.tags,
                    station.codec,
                    station.bitrate ? `${station.bitrate} kbps` : '',
                  ]),
                  onPlay: () => addAndMaybePlay(station, true),
                  onAdd: () => addAndMaybePlay(station, false),
                }))}
              />
            )}
          </div>
        )}
      </form>

      <form
        className="rounded-md border p-3"
        onSubmit={(event) => {
          event.preventDefault();
          addAndMaybePlay(
            {
              name: custom.name.trim(),
              streamUrl: custom.streamUrl.trim(),
              homepage: '',
              favicon: '',
              country: '',
              language: '',
              tags: '',
              codec: '',
              bitrate: 0,
              source: 'custom',
              externalId: '',
            },
            false,
          );
          setCustom({ name: '', streamUrl: '' });
        }}
      >
        <p className="mb-2 text-sm font-medium">{t('music.radioCustom')}</p>
        <div className="flex flex-wrap gap-2">
          <Input
            value={custom.name}
            onChange={(event) => setCustom({ ...custom, name: event.target.value })}
            placeholder={t('music.radioName')}
            aria-label={t('music.radioName')}
            className={inputClass}
            required
          />
          <Input
            value={custom.streamUrl}
            onChange={(event) => setCustom({ ...custom, streamUrl: event.target.value })}
            placeholder={t('music.radioStreamUrl')}
            aria-label={t('music.radioStreamUrl')}
            className={`${inputClass} basis-72`}
            required
          />
          <Button
            variant="outline"
            size="sm"
            type="submit"
            disabled={addStation.isPending}
            className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-50"
          >
            <Plus className="size-4" /> {t('music.radioAdd')}
          </Button>
        </div>
      </form>
    </div>
  );
}

function SeededRadio({
  onPlayLocalIds,
}: {
  onPlayLocalIds?: ((ids: number[]) => void) | undefined;
}) {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const [kind, setKind] = useState<'song' | 'artist' | 'genre' | 'mood'>('mood');
  const [seed, setSeed] = useState('focus');
  const [submitted, setSubmitted] = useState<{ kind: typeof kind; seed: string } | null>(null);
  const radio = useQuery({
    ...trpc.music.radioSeeded.queryOptions({
      kind: submitted?.kind ?? 'mood',
      seed: submitted?.seed ?? 'focus',
      limit: 25,
      excludeIds: [],
    }),
    enabled: submitted !== null,
  });
  const inputClass = 'min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm';
  return (
    <form
      className="rounded-md border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        setSubmitted({ kind, seed });
      }}
    >
      <p className="mb-2 text-sm font-medium">{t('music.radioSeeded')}</p>
      <div className="flex flex-wrap gap-2">
        <ChoiceSelect
          aria-label={t('a11y.seedKind')}
          value={kind}
          onValueChange={(e) => setKind(e as typeof kind)}
          className={inputClass}
        >
          <option value="song">{t('music.radioSeedSong')}</option>
          <option value="artist">{t('music.radioSeedArtist')}</option>
          <option value="genre">{t('music.radioSeedGenre')}</option>
          <option value="mood">{t('music.radioSeedMood')}</option>
        </ChoiceSelect>
        {kind === 'mood' ? (
          <ChoiceSelect
            aria-label={t('a11y.seed')}
            value={seed}
            onValueChange={(e) => setSeed(e)}
            className={inputClass}
          >
            {['focus', 'chill', 'workout', 'party', 'sleep', 'drive'].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </ChoiceSelect>
        ) : (
          <Input
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
            placeholder={t('music.radioSeed')}
            aria-label={t('music.radioSeed')}
            className={inputClass}
            required
          />
        )}
        <Button
          variant="outline"
          size="sm"
          type="submit"
          className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
        >
          {t('music.radioGenerate')}
        </Button>
        {(radio.data?.picks.length ?? 0) > 0 && (
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
            onClick={() => onPlayLocalIds?.(radio.data!.picks.map((p) => p.id))}
          >
            <Play className="size-4" /> {t('music.radioPlay')}
          </Button>
        )}
      </div>
      {radio.data && (
        <ul className="mt-2 flex flex-col text-sm">
          {radio.data.picks.map((pick) => (
            <li key={pick.id} className="flex justify-between gap-2 px-2 py-1">
              <span className="truncate">
                {pick.title} — {pick.artist}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{pick.reason}</span>
            </li>
          ))}
          {radio.data.picks.length === 0 && (
            <li className="px-2 py-1 text-muted-foreground">{t('music.radioSeedEmpty')}</li>
          )}
        </ul>
      )}
    </form>
  );
}

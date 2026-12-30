import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
import { fetchAllKeysetPages } from '@dockflow/lib/fetch-all-keyset-pages';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Save, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { fetchAllKeysetPages } from '@/lib/fetch-all-keyset-pages';
import { MIX_MOODS, type MixMood } from '@/lib/music-dynamic-mixes';
import { requestMusicPlayback } from '@/lib/request-music-playback';
import { useTRPC } from '@/lib/trpc';
import { formatMusicDuration } from './format-music-duration';

const FOLLOWED_KEY = 'dockflow.music.followedArtists';

function followedArtistNames(): string[] {
  try {
    const parsed = JSON.parse(readScopedMirror(FOLLOWED_KEY) ?? '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) =>
        entry && typeof entry === 'object' && 'name' in entry
          ? String((entry as { name: unknown }).name)
          : '',
      )
      .filter(Boolean);
  } catch (error) {
    ignoreCaughtError(
      'read music followed artists',
      error,
      'an unreadable followed-artists list reads as empty',
    );
    return [];
  }
}

/**
 * Dynamic mixes (slice 38): daily/weekly/on-repeat/repeat-rewind/
 * discover/release-radar/blend/time-capsule/mood/smart-shuffle cards
 * generated server-side, with play + save-as-playlist, mood/decade
 * pickers, blend second-taste input and seed-track smart shuffle.
 */
export function MusicMixesView() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const client = { music: getMusicHost().useMusicClient() };
  const queryClient = useQueryClient();
  const [mood, setMood] = useState<MixMood>('focus');
  const [decade, setDecade] = useState('');
  const [blend, setBlend] = useState('');
  const [seedTrackId, setSeedTrackId] = useState('');
  const [saved, setSaved] = useState('');

  const options = useMemo(
    () => ({
      limit: 25,
      mood,
      decade: decade ? Number(decade) : undefined,
      followedArtists: followedArtistNames(),
      blendArtists: blend
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean),
      seedTrackId: seedTrackId ? Number(seedTrackId) : undefined,
    }),
    [mood, decade, blend, seedTrackId],
  );
  const mixes = useQuery(trpc.music.dynamicMixes.queryOptions(options));
  const library = useQuery({
    queryKey: trpc.music.library.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.library.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const save = useMutation(
    trpc.music.saveDynamicMix.mutationOptions({
      onSuccess: (result) => {
        setSaved(result.playlist?.name ?? '');
        fireAndForget(
          'invalidate music playlists queries',
          queryClient.invalidateQueries({ queryKey: trpc.music.playlists.queryKey() }),
        );
      },
    }),
  );

  const decades = useMemo(() => {
    const years = (library.data ?? [])
      .map((track) => track.year)
      .filter((year): year is number => year != null);
    return [...new Set(years.map((year) => Math.floor(year / 10) * 10))].sort((a, b) => b - a);
  }, [library.data]);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div>
        <p className="flex items-center gap-2 text-sm font-medium">
          <Sparkles className="size-4" /> {t('music.mixes')}
        </p>
        <p className="text-xs text-muted-foreground">{t('music.mixesHint')}</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs">
          {t('music.mixesMood')}
          <select
            className="rounded-md border bg-background px-2 py-1.5 text-sm"
            value={mood}
            onChange={(event) => setMood(event.target.value as MixMood)}
          >
            {MIX_MOODS.map((entry) => (
              <option key={entry} value={entry}>
                {t(`music.mixesMood_${entry}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          {t('music.mixesDecade')}
          <select
            className="rounded-md border bg-background px-2 py-1.5 text-sm"
            value={decade}
            onChange={(event) => setDecade(event.target.value)}
          >
            <option value="">{t('music.mixesDecadeAuto')}</option>
            {decades.map((entry) => (
              <option key={entry} value={entry}>
                {entry}s
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs">
          {t('music.mixesBlend')}
          <input
            className="rounded-md border bg-background px-2 py-1.5 text-sm"
            value={blend}
            onChange={(event) => setBlend(event.target.value)}
            placeholder={t('music.mixesBlendPlaceholder')}
            aria-label={t('music.mixesBlendPlaceholder')}
          />
        </label>
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs">
          {t('music.mixesSeed')}
          <select
            className="rounded-md border bg-background px-2 py-1.5 text-sm"
            value={seedTrackId}
            onChange={(event) => setSeedTrackId(event.target.value)}
          >
            <option value="">{t('music.mixesSeedAuto')}</option>
            {(library.data ?? []).slice(0, 200).map((track) => (
              <option key={track.id} value={track.id}>
                {track.title} — {track.artist}
              </option>
            ))}
          </select>
        </label>
      </div>
      {saved && (
        <p className="text-xs text-muted-foreground">
          {t('music.mixesSaved')}: {saved}
        </p>
      )}
      {mixes.isLoading && (
        <p className="text-sm text-muted-foreground">{t('music.mixesLoading')}</p>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {(mixes.data ?? []).map((mix) => (
          <section key={mix.kind} className="min-w-0 rounded-lg border p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{mix.title}</p>
                <p className="text-xs text-muted-foreground">
                  {mix.subtitle} · {mix.stats.tracks} {t('music.mixesTracks')} ·{' '}
                  {formatMusicDuration(mix.stats.durationMs)}
                  {mix.stats.external > 0 && ` · ${mix.stats.external} ${t('music.mixesExternal')}`}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs hover:bg-muted disabled:opacity-50"
                  disabled={mix.trackIds.length === 0}
                  onClick={() => requestMusicPlayback({ trackIds: mix.trackIds, label: mix.title })}
                >
                  <Play className="size-3.5" /> {t('music.mixesPlay')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs hover:bg-muted disabled:opacity-50"
                  disabled={mix.trackIds.length === 0 || save.isPending}
                  onClick={() => save.mutate({ ...options, kind: mix.kind })}
                >
                  <Save className="size-3.5" /> {t('music.mixesSave')}
                </Button>
              </div>
            </div>
            {mix.tracks.length === 0 && mix.external.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">{t('music.mixesEmpty')}</p>
            ) : (
              <ol className="mt-2 flex flex-col gap-0.5">
                {mix.tracks.slice(0, 8).map((track) => (
                  <li key={track.id} className="min-w-0 truncate text-sm">
                    {track.title} <span className="text-muted-foreground">— {track.artist}</span>
                    {mix.reasons[track.id] && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {mix.reasons[track.id]}
                      </span>
                    )}
                  </li>
                ))}
                {mix.external.slice(0, 4).map((candidate) => (
                  <li key={candidate.ref} className="min-w-0 truncate text-sm">
                    {candidate.title}{' '}
                    <span className="text-muted-foreground">
                      — {candidate.artist} ({candidate.source})
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {candidate.reason}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

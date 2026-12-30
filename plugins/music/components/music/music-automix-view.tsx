import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Save, Shuffle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import type { EnergyArc } from '@/lib/music-automix';
import { useTRPC } from '@/lib/trpc';

/**
 * Music slice 12: automix view — generates a harmonic DJ set from the
 * analysed library (Camelot key, folded BPM, energy arc, loudness),
 * shows the crossfade plan per transition, and can play the set as the
 * queue or save it as a playlist.
 */

const ARCS: EnergyArc[] = ['build', 'peak', 'flat', 'cooldown'];

export function MusicAutomixView({
  onPlaySet,
}: {
  onPlaySet: (trackIds: number[], label: string) => void;
}) {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const queryClient = useQueryClient();
  const [arc, setArc] = useState<EnergyArc>('build');
  const [length, setLength] = useState(20);
  const [nonce, setNonce] = useState(0);

  const plan = useQuery({
    ...trpc.music.automixPlan.queryOptions({
      seedTrackId: null,
      length,
      arc,
      artistSpacing: 3,
      analysedOnly: false,
    }),
    enabled: nonce > 0,
  });
  const save = useMutation(trpc.music.automixSavePlaylist.mutationOptions());
  const data = nonce > 0 ? plan.data : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t('music.automixHint')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-sm">
          {t('music.automixArc')}
          <select
            value={arc}
            onChange={(event) => setArc(event.target.value as EnergyArc)}
            className="rounded-md border bg-background px-2 py-1.5 text-sm"
          >
            {ARCS.map((value) => (
              <option key={value} value={value}>
                {t(`music.automixArc_${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1 text-sm" htmlFor="music-automix-length">
          {t('music.automixLength')}
          <NumericInput
            id="music-automix-length"
            min={2}
            max={200}
            value={length}
            onChange={setLength}
            className="w-20"
          />
        </label>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
          onClick={() => setNonce((value) => value + 1)}
        >
          <Shuffle className="size-4" /> {t('music.automixGenerate')}
        </Button>
        {data && data.tracks.length > 0 && (
          <>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
              onClick={() =>
                onPlaySet(
                  data.tracks.map((track) => track.id),
                  t('music.automix'),
                )
              }
            >
              <Play className="size-4" /> {t('music.automixPlaySet')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
              disabled={save.isPending}
              onClick={() =>
                save.mutate(
                  {
                    name: `${t('music.automix')} ${new Date().toLocaleDateString(getAccountLocale().locale, { timeZone: getAccountLocale().timeZone })}`,
                    trackIds: data.tracks.map((track) => track.id),
                  },
                  {
                    onSuccess: () => {
                      toast.add({ type: 'success', title: t('music.automixSaved') });
                      fireAndForget(
                        'invalidate music playlists queries',
                        queryClient.invalidateQueries({
                          queryKey: trpc.music.playlists.queryKey(),
                        }),
                      );
                    },
                  },
                )
              }
            >
              <Save className="size-4" /> {t('music.automixSavePlaylist')}
            </Button>
          </>
        )}
      </div>

      {plan.isFetching && <p className="text-sm text-muted-foreground">…</p>}
      {data && data.tracks.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('music.automixEmpty')}</p>
      )}
      {data && data.tracks.length > 0 && (
        <>
          <p className="text-sm text-muted-foreground">
            {t('music.automixSummary', {
              count: data.tracks.length,
              score: data.averageScore,
              analysed: data.analysedTracks,
              total: data.libraryTracks,
            })}
          </p>
          <ol className="flex flex-col">
            {data.tracks.map((track, index) => {
              const transition = data.transitions[index - 1];
              return (
                <li key={track.id} className="flex flex-col">
                  {transition && (
                    <p className="px-2 py-0.5 text-xs text-muted-foreground">
                      ↓ {transition.score} · {t(`music.keyRelation_${transition.keyRelation}`)}
                      {transition.bpmDeltaPct !== null
                        ? ` · ${transition.bpmDeltaPct > 0 ? '+' : ''}${transition.bpmDeltaPct}% BPM`
                        : ''}
                      {transition.tempoAdjustPct
                        ? ` · ${t('music.automixTempoAdjust', { pct: transition.tempoAdjustPct })}`
                        : ''}
                      {` · ${t('music.automixCrossfade', { sec: transition.crossfadeSec, curve: transition.curve })}`}
                    </p>
                  )}
                  <div className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                    <span className="w-6 shrink-0 text-end text-xs text-muted-foreground">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {track.title}
                      {track.artist ? (
                        <span className="text-muted-foreground"> — {track.artist}</span>
                      ) : null}
                    </span>
                    {track.musicalKey ? (
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs">
                        {track.musicalKey}
                      </span>
                    ) : null}
                    {track.bpm ? (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {track.bpm} BPM
                      </span>
                    ) : null}
                    {track.energy !== null ? (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        ⚡{Math.round(track.energy * 100)}
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}

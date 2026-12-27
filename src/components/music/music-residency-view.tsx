import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HardDrive, MonitorSmartphone, Play, Server, Star, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import {
  LOCATION_KINDS,
  type LocationKind,
  RESIDENCY_FILTERS,
  type ResidencyFilter,
} from '@/lib/music-residency';
import { useTRPC } from '@/lib/trpc';

const DEVICE_KEY = 'dockflow.music.deviceId';

function thisDeviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = `device-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
}

/**
 * Library residency (slice 34): where every copy of each recording
 * lives — this device, server, remote, relay, YouTube — with usage
 * per kind, storage filters, per-track locations, preferred-copy
 * choice and the resolver's pick for this device.
 */
export function MusicResidencyView({ onPlayLocal }: { onPlayLocal: (trackId: number) => void }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<ResidencyFilter>('all');
  const [openTrack, setOpenTrack] = useState<number | null>(null);
  const [newKind, setNewKind] = useState<LocationKind>('remote');
  const [newUri, setNewUri] = useState('');
  const [clientEstimate, setClientEstimate] = useState<string>('');
  const deviceId = thisDeviceId();

  useEffect(() => {
    void navigator.storage
      ?.estimate()
      .then((estimate) => {
        if (estimate.quota)
          setClientEstimate(`${formatBytes(estimate.usage ?? 0)} / ${formatBytes(estimate.quota)}`);
      })
      .catch(() => {});
  }, []);

  const summary = useQuery(
    trpc.music.residencySummary.queryOptions({ filter, context: { deviceId } }),
  );
  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: trpc.music.residencySummary.queryKey() });
  const setPreferred = useMutation({
    ...trpc.music.setPreferredLocation.mutationOptions(),
    onSuccess: invalidate,
  });
  const addLocation = useMutation({
    ...trpc.music.addTrackLocation.mutationOptions(),
    onSuccess: () => {
      setNewUri('');
      invalidate();
    },
    onError: () => toast.add({ type: 'error', title: t('music.residencyAddFailed') }),
  });
  const removeLocation = useMutation({
    ...trpc.music.removeTrackLocation.mutationOptions(),
    onSuccess: invalidate,
  });

  const usage = summary.data?.usage;
  const maxBytes = Math.max(1, ...LOCATION_KINDS.map((kind) => usage?.byKind[kind].bytes ?? 0));

  return (
    <div className="flex min-w-0 flex-col gap-3 p-3">
      <p className="text-sm text-muted-foreground">{t('music.residencyHint')}</p>

      <section className="rounded-lg border p-3">
        <h3 className="mb-2 flex items-center gap-2 text-sm font-medium">
          <HardDrive className="size-4" /> {t('music.residencyUsage')}
        </h3>
        <div className="flex flex-col gap-1.5">
          {LOCATION_KINDS.map((kind) => (
            <div key={kind} className="flex items-center gap-2 text-sm">
              <span className="w-24 shrink-0">{t(`music.residencyKind_${kind}`)}</span>
              <div className="h-2 min-w-0 flex-1 rounded bg-muted">
                <div
                  className="h-2 rounded bg-primary"
                  style={{ width: `${((usage?.byKind[kind].bytes ?? 0) / maxBytes) * 100}%` }}
                />
              </div>
              <span className="shrink-0 text-muted-foreground">
                {usage?.byKind[kind].tracks ?? 0} · {formatBytes(usage?.byKind[kind].bytes ?? 0)}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {t('music.residencyMultiCopy', { count: usage?.multiCopyTracks ?? 0 })} ·{' '}
          {t('music.residencyUnavailableCount', { count: usage?.unavailableTracks ?? 0 })}
          {clientEstimate ? ` · ${t('music.residencyClientEstimate')}: ${clientEstimate}` : ''}
        </p>
      </section>

      <div className="flex flex-wrap gap-1">
        {RESIDENCY_FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`rounded-md border px-2 py-1 text-sm ${filter === value ? 'bg-muted font-medium' : ''}`}
          >
            {t(`music.residencyFilter_${value.replace(/-/g, '_')}`)}
          </button>
        ))}
      </div>

      <div className="flex min-w-0 flex-col">
        {(summary.data?.tracks ?? []).map((track) => (
          <div key={track.id} className="border-b py-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                aria-label={t('music.play')}
                disabled={!track.badges.playableHere}
                onClick={() => onPlayLocal(track.id)}
                className="shrink-0 rounded-sm p-1 hover:bg-accent disabled:opacity-40"
              >
                <Play className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpenTrack(openTrack === track.id ? null : track.id)}
                className="min-w-0 flex-1 truncate text-left text-sm"
              >
                {track.title}{' '}
                <span className="text-muted-foreground">
                  {track.artist} · {track.album}
                </span>
              </button>
              <span className="flex shrink-0 gap-1">
                {track.badges.kinds.map((kind) => (
                  <span
                    key={kind}
                    className="rounded border px-1.5 py-0.5 text-[11px] text-muted-foreground"
                  >
                    {kind === 'client' ? (
                      <MonitorSmartphone className="mr-0.5 inline size-3" />
                    ) : kind === 'server' ? (
                      <Server className="mr-0.5 inline size-3" />
                    ) : null}
                    {t(`music.residencyKind_${kind}`)}
                  </span>
                ))}
                {track.badges.copyCount > 1 ? (
                  <span className="rounded border px-1.5 py-0.5 text-[11px]">
                    ×{track.badges.copyCount}
                  </span>
                ) : null}
              </span>
            </div>
            {openTrack === track.id ? (
              <div className="mt-2 flex flex-col gap-1 pl-8">
                {track.locations.map((location) => (
                  <div key={location.id} className="flex min-w-0 items-center gap-2 text-sm">
                    <span className="w-24 shrink-0">
                      {t(`music.residencyKind.${location.kind}`)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">
                      {location.deviceName || location.source || location.uri}
                      {location.format ? ` · ${location.format}` : ''}
                      {location.lossless ? ` · ${t('music.residencyLossless')}` : ''} ·{' '}
                      {t(`music.residencyAvailability_${location.availability.replace(/-/g, '_')}`)}
                    </span>
                    <button
                      type="button"
                      aria-label={t('music.residencyPreferred')}
                      onClick={() => setPreferred.mutate({ id: track.id, locationId: location.id })}
                      className={`shrink-0 rounded-sm p-1 hover:bg-accent ${location.preferred ? 'text-primary' : 'text-muted-foreground'}`}
                    >
                      <Star
                        className="size-4"
                        fill={location.preferred ? 'currentColor' : 'none'}
                      />
                    </button>
                    {!location.primary && location.id !== 'preview' ? (
                      <button
                        type="button"
                        aria-label={t('music.remove')}
                        onClick={() =>
                          removeLocation.mutate({ id: track.id, locationId: location.id })
                        }
                        className="shrink-0 rounded-sm p-1 hover:bg-accent"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    ) : null}
                  </div>
                ))}
                <form
                  className="mt-1 flex flex-wrap items-center gap-1"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (newUri.trim())
                      addLocation.mutate({
                        id: track.id,
                        location: {
                          kind: newKind,
                          uri: newUri.trim(),
                          ...(newKind === 'client' ? { deviceId } : {}),
                          availability: 'available',
                        },
                      });
                  }}
                >
                  <select
                    value={newKind}
                    onChange={(event) => setNewKind(event.target.value as LocationKind)}
                    className="rounded-md border bg-background px-2 py-1 text-sm"
                    aria-label={t('music.residencyAddCopy')}
                  >
                    {LOCATION_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {t(`music.residencyKind_${kind}`)}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newUri}
                    onChange={(event) => setNewUri(event.target.value)}
                    placeholder={t('music.residencyUriPlaceholder')}
                    className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-sm"
                  />
                  <button type="submit" className="rounded-md border px-2 py-1 text-sm">
                    {t('music.residencyAddCopy')}
                  </button>
                </form>
              </div>
            ) : null}
          </div>
        ))}
        {summary.data && summary.data.tracks.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{t('music.residencyEmpty')}</p>
        ) : null}
      </div>
    </div>
  );
}

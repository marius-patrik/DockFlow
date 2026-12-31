import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { collectionRef } from '@dockflow/lib/collection-ref';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { connectionAllowsDownload } from '@dockflow/lib/connection-allows-download';
import { formatOfflineBytes } from '@dockflow/lib/format-offline-bytes';
import { isOfflineQuality } from '@dockflow/lib/is-offline-quality';
import { planEviction } from '@dockflow/lib/plan-eviction';
import { endpointCredentials } from '@dockflow/lib/remote-servers/active-endpoint';
import { endpointMediaUrl } from '@dockflow/lib/remote-servers/endpoint-media-url';
import { getSettingsValues } from '@dockflow/lib/settings';
import { summarizeCachedDownloads } from '@dockflow/lib/summarize-cached-downloads';
import {
  type CachedDownload,
  OFFLINE_QUALITIES,
  type OfflineQuality,
  type OfflineScopeKind,
} from '@dockflow/plugin-music/functions/music-offline';
import { resolveMusicSettings } from '@dockflow/plugin-music/functions/resolve-music-settings';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, HardDrive, QrCode, Trash2, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getMusicHost } from '../music-host/get-music-host';
import {
  clearOfflineCache,
  downloadToOfflineCache,
  loadOfflineIndex,
  removeFromOfflineCache,
} from './music-offline-cache';

/**
 * Music slice 19: Offline & downloads view — download albums,
 * artists, playlists, smart playlists and favourites into the
 * client Cache Storage at a chosen quality (server transcodes),
 * storage management with a size cap, unmetered-only and
 * auto-download-favourites settings, portable ZIP export, and a
 * phone-sync QR. Downloaded tracks play from cache offline.
 */

const SETTINGS_KEY = 'dockflow.music.offline-settings';

interface OfflineSettings {
  quality: OfflineQuality;
  unmeteredOnly: boolean;
  autoFavourites: boolean;
  capMb: number;
}

function loadSettings(): OfflineSettings {
  // music.downloadQuality / music.storageLimitMb seed the offline
  // defaults until the user picks values in this view.
  const music = resolveMusicSettings(getSettingsValues());
  try {
    const raw = JSON.parse(readScopedMirror(SETTINGS_KEY) ?? '{}') as Record<string, unknown>;
    return {
      quality: isOfflineQuality(raw.quality) ? raw.quality : music.downloadQuality,
      unmeteredOnly: raw.unmeteredOnly === true,
      autoFavourites: raw.autoFavourites === true,
      capMb:
        raw.capMb === undefined
          ? music.storageLimitMb
          : Math.max(0, Math.min(100_000, Number(raw.capMb) || 0)),
    };
  } catch {
    return {
      quality: music.downloadQuality,
      unmeteredOnly: false,
      autoFavourites: false,
      capMb: music.storageLimitMb,
    };
  }
}

function currentConnection() {
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string; type?: string | undefined };
  };
  return nav.connection ?? null;
}

export function MusicOfflineView() {
  const { t } = useTranslation();
  const musicApi = getMusicHost().useMusicApi();
  const trpc = useMemo(() => ({ music: musicApi }), [musicApi]);
  const queryClient = useQueryClient();
  const [settings, setSettings] = useState<OfflineSettings>(loadSettings);
  const [downloads, setDownloads] = useState<CachedDownload[]>(loadOfflineIndex);
  const [busyRef, setBusyRef] = useState<string | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [downloadedOnly, setDownloadedOnly] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const autoRanFor = useRef<string>('');

  const collections = useQuery({ ...trpc.music.offlineCollections.queryOptions() });
  const storage = useQuery({ ...trpc.music.offlineStorage.queryOptions() });
  const clearTranscode = useMutation(trpc.music.clearTranscodeCache.mutationOptions());
  const utils = {
    plan: (kind: OfflineScopeKind, key: string, quality: OfflineQuality) =>
      queryClient.fetchQuery(trpc.music.offlinePlan.queryOptions({ kind, key, quality })),
    portable: (kind: OfflineScopeKind, key: string, quality: OfflineQuality) =>
      queryClient.fetchQuery(trpc.music.portableExport.queryOptions({ kind, key, quality })),
  };

  useEffect(() => {
    writeScopedMirror(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const summary = summarizeCachedDownloads(downloads);
  const downloadedRefs = new Map<string, number>();
  for (const entry of summary.byCollection) downloadedRefs.set(entry.ref, entry.trackCount);

  const downloadCollection = useCallback(
    async (kind: OfflineScopeKind, key: string) => {
      if (!connectionAllowsDownload(currentConnection(), settings.unmeteredOnly)) {
        toast.add({ type: 'error', title: t('music.offlineMeteredBlocked') });
        return;
      }
      const ref = collectionRef(kind, key);
      setBusyRef(ref);
      try {
        const plan = await queryClient.fetchQuery(
          trpc.music.offlinePlan.queryOptions({ kind, key, quality: settings.quality }),
        );
        const already = new Set(
          loadOfflineIndex()
            .filter((entry) => entry.quality === settings.quality)
            .map((entry) => entry.trackId),
        );
        let done = 0;
        for (const item of plan.items) {
          if (already.has(item.trackId)) continue;
          await downloadToOfflineCache(item, settings.quality, ref);
          done += 1;
        }
        // Enforce the storage cap oldest-first after a download run.
        if (settings.capMb > 0) {
          for (const evict of planEviction(loadOfflineIndex(), settings.capMb * 1024 * 1024)) {
            await removeFromOfflineCache(evict);
          }
        }
        setDownloads(loadOfflineIndex());
        toast.add({
          type: 'success',
          title: t('music.offlineDownloaded', { count: done, label: plan.label }),
        });
      } catch {
        toast.add({ type: 'error', title: t('music.offlineDownloadFailed') });
      } finally {
        setBusyRef(null);
      }
    },
    [settings, t, queryClient, trpc],
  );

  // Auto-download favourites + smart playlists: once per
  // collection-set/quality change, missing tracks only.
  useEffect(() => {
    if (!settings.autoFavourites || !online || !collections.data) return;
    const targets = collections.data.filter(
      (collection) => collection.kind === 'favourites' || collection.kind === 'smart',
    );
    const signature = `${settings.quality}:${targets
      .map(
        (collection) =>
          `${collection.kind}:${collection.key}=${collection.downloadableIds.join(',')}`,
      )
      .join(';')}`;
    if (autoRanFor.current === signature) return;
    const have = new Set(
      downloads.filter((entry) => entry.quality === settings.quality).map((entry) => entry.trackId),
    );
    autoRanFor.current = signature;
    fireAndForget(
      'download music offline collections',
      (async () => {
        for (const target of targets) {
          if (target.downloadableIds.some((id) => !have.has(id))) {
            await downloadCollection(target.kind, target.key);
          }
        }
      })(),
    );
  }, [
    settings.autoFavourites,
    settings.quality,
    online,
    collections.data,
    downloads,
    downloadCollection,
  ]);

  const exportPortable = async (kind: OfflineScopeKind, key: string) => {
    const ref = collectionRef(kind, key);
    setBusyRef(ref);
    try {
      const manifest = await utils.portable(kind, key, settings.quality);
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      for (const entry of manifest.entries) {
        const response = await fetch(endpointMediaUrl(entry.url) ?? entry.url, {
          credentials: endpointCredentials(),
        });
        if (!response.ok) throw new Error(String(response.status));
        zip.file(entry.path, await response.blob());
      }
      zip.file(manifest.playlistFilename, manifest.playlist);
      const blob = await zip.generateAsync({ type: 'blob' });
      const anchor = document.createElement('a');
      anchor.href = URL.createObjectURL(blob);
      anchor.download = `${manifest.label.replace(/[\\/:*?"<>|]/g, '_') || 'music'}.zip`;
      anchor.click();
      URL.revokeObjectURL(anchor.href);
      toast.add({ type: 'success', title: t('music.offlineExported', { label: manifest.label }) });
    } catch {
      toast.add({ type: 'error', title: t('music.offlineDownloadFailed') });
    } finally {
      setBusyRef(null);
    }
  };

  const showSyncQr = async () => {
    try {
      const manifest = await queryClient.fetchQuery(
        trpc.music.syncManifest.queryOptions({ quality: settings.quality }),
      );
      const payload = JSON.stringify({
        dockflowMusicSync: 1,
        origin: window.location.origin,
        quality: manifest.quality,
        trackCount: manifest.trackCount,
        totalBytes: manifest.totalBytes,
        collections: manifest.collections.slice(0, 20),
      });
      const { default: QRCode } = await import('qrcode');
      setQr(await QRCode.toDataURL(payload, { width: 240, margin: 1 }));
    } catch {
      toast.add({ type: 'error', title: t('music.offlineDownloadFailed') });
    }
  };

  const visibleCollections = (collections.data ?? []).filter(
    (collection) =>
      !downloadedOnly ||
      (downloadedRefs.get(collectionRef(collection.kind, collection.key)) ?? 0) > 0,
  );

  return (
    <div className="flex flex-col gap-4 p-4">
      <div>
        <p className="text-base font-medium">{t('music.offline')}</p>
        <p className="text-sm text-muted-foreground">{t('music.offlineHint')}</p>
        {!online && (
          <p className="mt-1 flex items-center gap-1 text-sm text-warning">
            <WifiOff className="size-4" /> {t('music.offlineModeActive')}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-sm">
          {t('music.offlineQuality')}
          <select
            className="rounded-md border bg-background px-2 py-1.5"
            value={settings.quality}
            onChange={(event) =>
              setSettings((prev) => ({
                ...prev,
                quality: isOfflineQuality(event.target.value) ? event.target.value : 'normal',
              }))
            }
          >
            {OFFLINE_QUALITIES.map((quality) => (
              <option key={quality} value={quality}>
                {t(`music.offlineQuality_${quality}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={settings.unmeteredOnly}
            onChange={(event) =>
              setSettings((prev) => ({ ...prev, unmeteredOnly: event.target.checked }))
            }
          />
          {t('music.offlineUnmeteredOnly')}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={settings.autoFavourites}
            onChange={(event) =>
              setSettings((prev) => ({ ...prev, autoFavourites: event.target.checked }))
            }
          />
          {t('music.offlineAutoFavourites')}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={downloadedOnly}
            onChange={(event) => setDownloadedOnly(event.target.checked)}
          />
          {t('music.offlineDownloadedOnly')}
        </label>
        <label className="flex flex-col gap-1 text-sm" htmlFor="music-offline-cap-mb">
          {t('music.offlineCapMb')}
          <NumericInput
            id="music-offline-cap-mb"
            min={0}
            unit="MB"
            className="w-28"
            value={settings.capMb}
            onChange={(capMb) => setSettings((prev) => ({ ...prev, capMb }))}
          />
        </label>
      </div>

      <div className="rounded-md border p-3 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <HardDrive className="size-4" /> {t('music.offlineStorage')}
        </p>
        <p className="text-muted-foreground">
          {t('music.offlineStorageSummary', {
            size: formatOfflineBytes(summary.totalBytes),
            count: summary.trackCount,
          })}
          {storage.data &&
            ` · ${t('music.offlineServerStorage', {
              library: formatOfflineBytes(storage.data.libraryBytes),
              cache: formatOfflineBytes(storage.data.transcodeCache.bytes),
            })}`}
        </p>
        <div className="mt-2 flex gap-2">
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
            onClick={() => {
              fireAndForget(
                'clear music offline cache',
                clearOfflineCache().then(() => setDownloads([])),
              );
            }}
          >
            {t('music.offlineClearDownloads')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
            onClick={() =>
              clearTranscode.mutate(undefined, {
                onSuccess: () => {
                  fireAndForget(
                    'invalidate music offline storage queries',
                    queryClient.invalidateQueries({
                      queryKey: trpc.music.offlineStorage.queryKey(),
                    }),
                  );
                  toast.add({ type: 'success', title: t('music.offlineCacheCleared') });
                },
              })
            }
          >
            {t('music.offlineClearTranscodeCache')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
            onClick={() => void showSyncQr()}
          >
            <QrCode className="size-4" /> {t('music.offlineSyncPhone')}
          </Button>
        </div>
        {qr && (
          <div className="mt-3">
            <img src={qr} alt={t('music.offlineSyncPhone')} className="size-40" />
            <p className="text-muted-foreground">{t('music.offlineSyncHint')}</p>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1">
        {visibleCollections.map((collection) => {
          const ref = collectionRef(collection.kind, collection.key);
          const have = downloadedRefs.get(ref) ?? 0;
          return (
            <div
              key={ref}
              className="flex items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{collection.label}</p>
                <p className="text-muted-foreground">
                  {t(`music.offlineKind_${collection.kind}`)} ·{' '}
                  {t('music.offlineCollectionSummary', {
                    have,
                    total: collection.downloadableIds.length,
                    size: formatOfflineBytes(collection.totalBytes[settings.quality]),
                  })}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className="flex items-center gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                disabled={busyRef !== null || collection.downloadableIds.length === 0}
                onClick={() => void downloadCollection(collection.kind, collection.key)}
              >
                <Download className="size-4" />
                {busyRef === ref ? t('music.offlineDownloading') : t('music.offlineDownload')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                disabled={busyRef !== null || collection.downloadableIds.length === 0}
                onClick={() => void exportPortable(collection.kind, collection.key)}
              >
                {t('music.offlineExportZip')}
              </Button>
            </div>
          );
        })}
        {visibleCollections.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('music.offlineEmpty')}</p>
        )}
      </div>

      {downloads.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">{t('music.offlineDownloadedTracks')}</p>
          {downloads.map((download) => (
            <div
              key={`${download.trackId}:${download.quality}`}
              className="flex items-center gap-3 rounded-md px-2 py-1 text-sm hover:bg-muted"
            >
              <p className="min-w-0 flex-1 truncate">
                {download.artist} — {download.title}
                <span className="text-muted-foreground">
                  {' '}
                  · {t(`music.offlineQuality_${download.quality}`)} ·{' '}
                  {formatOfflineBytes(download.bytes)}
                </span>
              </p>
              <Button
                variant="outline"
                size="sm"
                type="button"
                aria-label={t('music.offlineRemove')}
                className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => {
                  fireAndForget(
                    'remove music offline download',
                    removeFromOfflineCache(download).then(setDownloads),
                  );
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

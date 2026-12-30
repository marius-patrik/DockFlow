import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FolderOpen,
  HardDrive,
  MonitorSmartphone,
  Play,
  RefreshCw,
  Server,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { clientSourceCapability } from '@/lib/client-source-capability';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import { isClientAudioPath } from '@/lib/is-client-audio-path';
import {
  LOCATION_KINDS,
  type LocationKind,
  RESIDENCY_FILTERS,
  type ResidencyFilter,
} from '@/lib/music-residency';
import type { RecoveryAction, ResidencyDepthPrefs } from '@/lib/music-residency-depth';
import { normalizeResidencyDepthPrefs } from '@/lib/normalize-residency-depth-prefs';
import { recoveryActionsFor } from '@/lib/recovery-actions-for';
import { useTRPC, useTRPCClient } from '@/lib/trpc';

const DEVICE_KEY = 'dockflow.music.deviceId';
const PREFS_KEY = 'dockflow.music.residencyPrefs';
const IDB_NAME = 'dockflow-music';
const IDB_STORE = 'client-folders';

function thisDeviceId(): string {
  let id = readScopedMirror(DEVICE_KEY);
  if (!id) {
    id = `device-${Math.random().toString(36).slice(2, 10)}`;
    writeScopedMirror(DEVICE_KEY, id);
  }
  return id;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
}

/** Minimal File System Access shapes (not in the TS DOM lib). */
interface FsFileHandle {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
}
interface FsDirectoryHandle {
  kind: 'directory';
  name: string;
  values: () => AsyncIterable<FsFileHandle | FsDirectoryHandle>;
  getDirectoryHandle: (name: string) => Promise<FsDirectoryHandle>;
  getFileHandle: (name: string) => Promise<FsFileHandle>;
  queryPermission?: (opts: { mode: 'read' }) => Promise<string>;
  requestPermission?: (opts: { mode: 'read' }) => Promise<string>;
}

interface ManifestEntry {
  relPath: string;
  sizeBytes: number;
  mtimeMs: number;
}

interface SavedFolder {
  id: string;
  name: string;
  addedAt: string;
  lastScanAt: string | null;
  trackCount: number;
  manifest: ManifestEntry[];
  permission: string;
  handle: FsDirectoryHandle | null;
}

function openFolderDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(IDB_STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbFolders(
  op: 'getAll' | 'put' | 'delete',
  folder?: SavedFolder,
): Promise<SavedFolder[]> {
  const db = await openFolderDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, op === 'getAll' ? 'readonly' : 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const request =
      op === 'getAll'
        ? store.getAll()
        : op === 'put' && folder
          ? store.put(folder)
          : store.delete(folder?.id ?? '');
    request.onsuccess = () => resolve(op === 'getAll' ? (request.result as SavedFolder[]) : []);
    request.onerror = () => reject(request.error);
  });
}

async function scanFolder(
  handle: FsDirectoryHandle,
  prefs: ResidencyDepthPrefs,
): Promise<ManifestEntry[]> {
  const manifest: ManifestEntry[] = [];
  const walk = async (dir: FsDirectoryHandle, prefix: string, depth: number): Promise<void> => {
    if (depth > prefs.maxDepth || manifest.length >= prefs.maxFiles) return;
    for await (const entry of dir.values()) {
      if (manifest.length >= prefs.maxFiles) return;
      const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.kind === 'directory') await walk(entry, relPath, depth + 1);
      else if (isClientAudioPath(relPath)) {
        const file = await entry.getFile();
        manifest.push({ relPath, sizeBytes: file.size, mtimeMs: file.lastModified });
      }
    }
  };
  await walk(handle, '', 0);
  return manifest;
}

export interface ClientFilePlay {
  trackId: number;
  title: string;
  artist: string;
  album: string;
  url: string;
}

/**
 * Library residency (slices 34+44): where every copy of each
 * recording lives, this device's saved folders (File System Access
 * handles in IndexedDB, permission re-grant, manifest rescan;
 * directory-input fallback with upload offer), usage per kind,
 * storage filters, per-track locations, preferred-copy choice,
 * recovery actions and copy plans.
 */
export function MusicResidencyView({
  onPlayLocal,
  onPlayClientFile,
}: {
  onPlayLocal: (trackId: number) => void;
  onPlayClientFile?: (play: ClientFilePlay) => void;
}) {
  const { t } = useTranslation();
  const musicApi = getMusicHost().useMusicApi();
  const trpc = useMemo(() => ({ music: musicApi }), [musicApi]);
  const musicClient = getMusicHost().useMusicClient();
  const trpcClient = useMemo(() => ({ music: musicClient }), [musicClient]);
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<ResidencyFilter>('all');
  const [openTrack, setOpenTrack] = useState<number | null>(null);
  const [newKind, setNewKind] = useState<LocationKind>('remote');
  const [newUri, setNewUri] = useState('');
  const [clientEstimate, setClientEstimate] = useState<string>('');
  const [folders, setFolders] = useState<SavedFolder[]>([]);
  const [busyFolder, setBusyFolder] = useState<string | null>(null);
  const [planText, setPlanText] = useState<string>('');
  const [prefs, setPrefs] = useState<ResidencyDepthPrefs>(() =>
    normalizeResidencyDepthPrefs(JSON.parse(readScopedMirror(PREFS_KEY) ?? 'null')),
  );
  const fallbackInput = useRef<HTMLInputElement | null>(null);
  const foldersLoaded = useRef(false);
  const fallbackFiles = useRef<File[]>([]);
  const deviceId = thisDeviceId();
  const capability = clientSourceCapability({
    hasDirectoryPicker: 'showDirectoryPicker' in window,
    hasIndexedDb: 'indexedDB' in window,
  });

  const summary = useQuery(
    trpc.music.residencySummary.queryOptions({ filter, context: { deviceId } }),
  );
  const deviceSources = useQuery(trpc.music.deviceSources.queryOptions());
  const invalidate = useCallback(() => {
    fireAndForget(
      'invalidate music residency summary queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.residencySummary.queryKey() }),
    );
    fireAndForget(
      'invalidate music device sources queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.deviceSources.queryKey() }),
    );
  }, [queryClient, trpc]);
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
  const syncSource = useMutation(trpc.music.clientSourceSync.mutationOptions());
  const upload = useMutation(trpc.music.uploadToLibrary.mutationOptions());

  const savePrefs = (next: ResidencyDepthPrefs) => {
    const normalised = normalizeResidencyDepthPrefs(next);
    setPrefs(normalised);
    writeScopedMirror(PREFS_KEY, JSON.stringify(normalised));
  };

  const syncFolder = useCallback(
    async (folder: SavedFolder, manifest: ManifestEntry[]) => {
      const result = await syncSource.mutateAsync({
        deviceId,
        deviceName: navigator.platform || 'This device',
        sourceName: folder.name,
        previous: folder.manifest,
        current: manifest,
        markMissing: prefs.markMissingOnRescan,
      });
      const next: SavedFolder = {
        ...folder,
        manifest,
        trackCount: manifest.length,
        lastScanAt: new Date().toISOString(),
        permission: 'granted',
      };
      setFolders((current) => current.map((entry) => (entry.id === folder.id ? next : entry)));
      if (next.handle)
        await idbFolders('put', next).catch((error) => {
          reportCaughtError('persist music residency folder', error);
        });
      toast.add({
        type: 'success',
        title: t('music.residencySyncResult', {
          registered: result.registered,
          updated: result.updated,
          missing: result.markedMissing,
        }),
      });
      invalidate();
      return next;
    },
    [deviceId, invalidate, prefs.markMissingOnRescan, syncSource, t],
  );

  const rescanFolder = useCallback(
    async (folder: SavedFolder, requestPermission: boolean) => {
      if (!folder.handle) return;
      setBusyFolder(folder.id);
      try {
        let permission = (await folder.handle.queryPermission?.({ mode: 'read' })) ?? 'granted';
        if (permission !== 'granted' && requestPermission)
          permission = (await folder.handle.requestPermission?.({ mode: 'read' })) ?? permission;
        if (permission !== 'granted') {
          setFolders((current) =>
            current.map((entry) => (entry.id === folder.id ? { ...entry, permission } : entry)),
          );
          return;
        }
        await syncFolder(folder, await scanFolder(folder.handle, prefs));
      } catch {
        toast.add({ type: 'error', title: t('music.residencySyncFailed') });
      } finally {
        setBusyFolder(null);
      }
    },
    [prefs, syncFolder, t],
  );

  useEffect(() => {
    if (foldersLoaded.current) return;
    foldersLoaded.current = true;
    void navigator.storage
      ?.estimate()
      .then((estimate) => {
        if (estimate.quota)
          setClientEstimate(`${formatBytes(estimate.usage ?? 0)} / ${formatBytes(estimate.quota)}`);
      })
      .catch((error) => {
        ignoreCaughtError(
          'estimate music client storage',
          error,
          'the storage estimate is display-only',
        );
      });
    if (!capability.canPersistHandles) return;
    void idbFolders('getAll')
      .then(async (saved) => {
        const withPermission = await Promise.all(
          saved.map(async (folder) => ({
            ...folder,
            permission:
              (await folder.handle?.queryPermission?.({ mode: 'read' }).catch((error) => {
                ignoreCaughtError(
                  'query music residency folder permission',
                  error,
                  'an unqueryable folder permission reads as unknown',
                );
                return 'unknown';
              })) ?? 'unknown',
          })),
        );
        setFolders(withPermission);
        if (prefs.autoRescanOnOpen)
          for (const folder of withPermission)
            if (folder.permission === 'granted') void rescanFolder(folder, false);
      })
      .catch((error) => {
        reportCaughtError('load persisted music residency folders', error);
      });
  }, [capability.canPersistHandles, prefs.autoRescanOnOpen, rescanFolder]);

  const addFolder = async () => {
    const picker = (
      window as unknown as {
        showDirectoryPicker?: () => Promise<FsDirectoryHandle>;
      }
    ).showDirectoryPicker;
    if (!picker) {
      fallbackInput.current?.click();
      return;
    }
    try {
      const handle = await picker();
      const folder: SavedFolder = {
        id: `folder-${Date.now().toString(36)}`,
        name: handle.name,
        addedAt: new Date().toISOString(),
        lastScanAt: null,
        trackCount: 0,
        manifest: [],
        permission: 'granted',
        handle,
      };
      setFolders((current) => [...current.filter((entry) => entry.name !== folder.name), folder]);
      await idbFolders('put', folder).catch((error) => {
        reportCaughtError('persist music residency folder', error);
      });
      setBusyFolder(folder.id);
      await syncFolder(folder, await scanFolder(handle, prefs));
    } catch {
      // Picker dismissed or sync failed; folder stays listed for rescan.
    } finally {
      setBusyFolder(null);
    }
  };

  const importFallbackFolder = async (files: FileList | null) => {
    if (!files?.length) return;
    fallbackFiles.current = [...files].filter((file) => isClientAudioPath(file.name));
    const first = fallbackFiles.current[0] as (File & { webkitRelativePath?: string }) | undefined;
    const name = first?.webkitRelativePath?.split('/')[0] || 'Imported folder';
    const manifest = fallbackFiles.current.slice(0, prefs.maxFiles).map((file) => {
      const relative =
        (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? file.name;
      return {
        relPath: relative.split('/').slice(1).join('/') || file.name,
        sizeBytes: file.size,
        mtimeMs: file.lastModified,
      };
    });
    const folder: SavedFolder = {
      id: `folder-${Date.now().toString(36)}`,
      name,
      addedAt: new Date().toISOString(),
      lastScanAt: null,
      trackCount: 0,
      manifest: [],
      permission: 'unknown',
      handle: null,
    };
    setFolders((current) => [...current, folder]);
    setBusyFolder(folder.id);
    try {
      await syncFolder(folder, manifest);
    } catch {
      toast.add({ type: 'error', title: t('music.residencySyncFailed') });
    } finally {
      setBusyFolder(null);
    }
  };

  const uploadFallbackFiles = async () => {
    let uploaded = 0;
    for (const file of fallbackFiles.current.slice(0, 50)) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 32768)
        binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
      await upload.mutateAsync({ filename: file.name, base64: btoa(binary) });
      uploaded += 1;
    }
    toast.add({ type: 'success', title: t('music.residencyUploaded', { count: uploaded }) });
    invalidate();
  };

  const playTrack = async (track: {
    id: number;
    title: string;
    artist: string;
    album: string;
    locations: Array<{ kind: LocationKind; uri: string; source: string; primary: boolean }>;
  }) => {
    const clientCopy = track.locations.find((location) => location.kind === 'client');
    const folder = clientCopy
      ? folders.find((entry) => entry.handle && entry.name === clientCopy.source)
      : undefined;
    if (clientCopy && folder?.handle && onPlayClientFile) {
      try {
        const segments = clientCopy.uri.split('/').slice(1);
        let dir = folder.handle;
        for (const segment of segments.slice(0, -1)) dir = await dir.getDirectoryHandle(segment);
        const fileHandle = await dir.getFileHandle(segments[segments.length - 1] ?? '');
        const file = await fileHandle.getFile();
        onPlayClientFile({
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          album: track.album,
          url: URL.createObjectURL(file),
        });
        return;
      } catch {
        toast.add({ type: 'error', title: t('music.residencyPlayFromDeviceFailed') });
      }
    }
    onPlayLocal(track.id);
  };

  const showCopyPlan = async (fromKind: LocationKind, sizeBytes: number | null) => {
    const plan = await trpcClient.music.copyMovePlan.query({
      fromKind,
      toKind: fromKind === 'client' ? 'server' : 'client',
      sizeBytes,
      deviceOnline: true,
    });
    setPlanText(
      plan.allowed
        ? t('music.residencyCopyPlanSteps', { steps: plan.steps.join(' → ') })
        : plan.reasons.join('; '),
    );
  };

  const runRecovery = (action: RecoveryAction, trackId: number, locationId: string) => {
    if (action === 'regrant-permission' || action === 'rescan-folder') {
      const folder = folders.find((entry) => entry.handle);
      if (folder) void rescanFolder(folder, action === 'regrant-permission');
    } else if (action === 'pick-folder-again') void addFolder();
    else if (action === 'play-other-copy') onPlayLocal(trackId);
    else if (action === 'remove-copy') removeLocation.mutate({ id: trackId, locationId });
  };

  const usage = summary.data?.usage;
  const maxBytes = Math.max(1, ...LOCATION_KINDS.map((kind) => usage?.byKind[kind].bytes ?? 0));

  return (
    <div className="flex min-w-0 flex-col gap-3 p-3">
      <p className="text-sm text-muted-foreground">{t('music.residencyHint')}</p>

      <section className="rounded-lg border p-3">
        <h3 className="mb-1 flex items-center gap-2 text-sm font-medium">
          <FolderOpen className="size-4" /> {t('music.residencyFolders')}
        </h3>
        <p className="mb-2 text-xs text-muted-foreground">
          {capability.mode === 'file-system-access'
            ? t('music.residencyFoldersHint')
            : t('music.residencyFolderFallback')}
        </p>
        <div className="flex flex-col gap-1.5">
          {folders.map((folder) => (
            <div key={folder.id} className="flex min-w-0 items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate">
                {folder.name}{' '}
                <span className="text-muted-foreground">
                  {t('music.residencyFolderTracks', { count: folder.trackCount })} ·{' '}
                  {folder.lastScanAt
                    ? new Date(folder.lastScanAt).toLocaleString(getAccountLocale().locale, {
                        timeZone: getAccountLocale().timeZone,
                      })
                    : t('music.residencyNeverScanned')}{' '}
                  · {t(`music.residencyPermission_${folder.permission}`)}
                </span>
              </span>
              {folder.handle ? (
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  disabled={busyFolder === folder.id}
                  onClick={() => void rescanFolder(folder, folder.permission !== 'granted')}
                  className="shrink-0 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm disabled:opacity-40"
                >
                  <RefreshCw className="me-1 inline size-3" />
                  {folder.permission === 'granted'
                    ? t('music.residencyRescan')
                    : t('music.residencyRegrant')}
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="icon-sm"
                type="button"
                aria-label={t('music.residencyRemoveFolder')}
                onClick={() => {
                  setFolders((current) => current.filter((entry) => entry.id !== folder.id));
                  void idbFolders('delete', folder).catch((error) => {
                    reportCaughtError('remove persisted music residency folder', error);
                  });
                }}
                className="shrink-0 rounded-sm p-1 hover:bg-accent"
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          {folders.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('music.residencyNoFolders')}</p>
          ) : null}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={() => void addFolder()}
            className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
          >
            <FolderOpen className="me-1 inline size-3" />
            {t('music.residencyAddFolder')}
          </Button>
          {fallbackFiles.current.length > 0 ? (
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => void uploadFallbackFiles()}
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
            >
              <Upload className="me-1 inline size-3" />
              {t('music.residencyUploadInstead')}
            </Button>
          ) : null}
          <input
            ref={fallbackInput}
            type="file"
            multiple
            {...{ webkitdirectory: '' }}
            className="hidden"
            onChange={(event) => void importFallbackFolder(event.target.files)}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={prefs.autoRescanOnOpen}
              onChange={(event) => savePrefs({ ...prefs, autoRescanOnOpen: event.target.checked })}
            />
            {t('music.residencyAutoRescan')}
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={prefs.markMissingOnRescan}
              onChange={(event) =>
                savePrefs({ ...prefs, markMissingOnRescan: event.target.checked })
              }
            />
            {t('music.residencyMarkMissing')}
          </label>
          <div className="flex items-center gap-1.5">
            {t('music.residencyMaxFiles')}
            <NumericInput
              aria-label={t('music.residencyMaxFiles')}
              min={50}
              max={20000}
              step={1}
              value={prefs.maxFiles}
              onChange={(maxFiles) => savePrefs({ ...prefs, maxFiles })}
              className="w-24"
            />
          </div>
        </div>
        {(deviceSources.data?.sources.length ?? 0) > 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {t('music.residencyDeviceSources')}:{' '}
            {deviceSources.data?.sources
              .map(
                (source) =>
                  `${source.deviceName || source.deviceId || '?'} / ${source.name} (${source.trackCount}${source.missingCount ? `, ${source.missingCount} ${t('music.residencyAvailability_missing')}` : ''})`,
              )
              .join(' · ')}
          </p>
        ) : null}
        {planText ? <p className="mt-2 text-xs text-muted-foreground">{planText}</p> : null}
      </section>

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
          <Button
            variant="outline"
            size="sm"
            key={value}
            type="button"
            aria-pressed={filter === value}
            data-highlight-active={filter === value || undefined}
            onClick={() => setFilter(value)}
            className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
          >
            {t(`music.residencyFilter_${value.replace(/-/g, '_')}`)}
          </Button>
        ))}
      </div>

      <div className="flex min-w-0 flex-col">
        {(summary.data?.tracks ?? []).map((track) => (
          <div key={track.id} className="border-b py-2">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                variant="ghost"
                size="icon-sm"
                type="button"
                aria-label={t('music.play')}
                disabled={!track.badges.playableHere}
                onClick={() => void playTrack(track)}
                className="shrink-0 rounded-sm p-1 hover:bg-accent disabled:opacity-40"
              >
                <Play className="size-4" />
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                onClick={() => setOpenTrack(openTrack === track.id ? null : track.id)}
                className="min-w-0 flex-1 truncate text-start text-sm"
              >
                {track.title}{' '}
                <span className="text-muted-foreground">
                  {track.artist} · {track.album}
                </span>
              </Button>
              <span className="flex shrink-0 gap-1">
                {track.badges.kinds.map((kind) => (
                  <span
                    key={kind}
                    className="rounded border px-1.5 py-0.5 text-caption text-muted-foreground"
                  >
                    {kind === 'client' ? (
                      <MonitorSmartphone className="me-0.5 inline size-3" />
                    ) : kind === 'server' ? (
                      <Server className="me-0.5 inline size-3" />
                    ) : null}
                    {t(`music.residencyKind_${kind}`)}
                  </span>
                ))}
                {track.badges.copyCount > 1 ? (
                  <span className="rounded border px-1.5 py-0.5 text-caption">
                    ×{track.badges.copyCount}
                  </span>
                ) : null}
              </span>
            </div>
            {openTrack === track.id ? (
              <div className="mt-2 flex flex-col gap-1 ps-8">
                {track.locations.map((location) => (
                  <div
                    key={location.id}
                    className="flex min-w-0 flex-wrap items-center gap-2 text-sm"
                  >
                    <span className="w-24 shrink-0">
                      {t(`music.residencyKind_${location.kind}`)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">
                      {location.deviceName || location.source || location.uri}
                      {location.format ? ` · ${location.format}` : ''}
                      {location.lossless ? ` · ${t('music.residencyLossless')}` : ''} ·{' '}
                      {t(`music.residencyAvailability_${location.availability.replace(/-/g, '_')}`)}
                    </span>
                    {location.kind === 'client' || location.kind === 'server' ? (
                      <Button
                        variant="plain"
                        size="none"
                        type="button"
                        onClick={() => void showCopyPlan(location.kind, location.sizeBytes)}
                        className="shrink-0 rounded-md border px-2 py-0.5 text-xs"
                      >
                        {t('music.residencyMakeEverywhere')}
                      </Button>
                    ) : null}
                    {recoveryActionsFor({
                      kind: location.kind,
                      availability: location.availability,
                      hasOtherPlayableCopy: track.badges.playableHere && track.locations.length > 1,
                    }).map((action) => (
                      <Button
                        variant="plain"
                        size="none"
                        key={action}
                        type="button"
                        onClick={() => runRecovery(action, track.id, location.id)}
                        className="shrink-0 rounded-md border px-2 py-0.5 text-xs"
                      >
                        {t(`music.residencyRecovery_${action.replace(/-/g, '_')}`)}
                      </Button>
                    ))}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      type="button"
                      aria-label={t('music.residencyPreferred')}
                      onClick={() => setPreferred.mutate({ id: track.id, locationId: location.id })}
                      className={`shrink-0 rounded-sm p-1 hover:bg-accent ${location.preferred ? 'text-primary' : 'text-muted-foreground'}`}
                    >
                      <Star
                        className="size-4"
                        fill={location.preferred ? 'currentColor' : 'none'}
                      />
                    </Button>
                    {!location.primary && location.id !== 'preview' ? (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        type="button"
                        aria-label={t('music.removeTrackLocation')}
                        onClick={() =>
                          removeLocation.mutate({ id: track.id, locationId: location.id })
                        }
                        className="shrink-0 rounded-sm p-1 hover:bg-accent"
                      >
                        <Trash2 className="size-4" />
                      </Button>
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
                    aria-label={t('music.residencyUriPlaceholder')}
                    className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1 text-sm"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    type="submit"
                    className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
                  >
                    {t('music.residencyAddCopy')}
                  </Button>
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

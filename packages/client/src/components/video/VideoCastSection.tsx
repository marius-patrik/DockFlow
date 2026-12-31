import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Cast, Pause, Play, Radio, Square, Tv, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { fetchAllKeysetPages } from '@/lib/fetch-all-keyset-pages';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { CAST_STATUS, RENDERER_PROFILES } from '@/lib/video-cast';

/**
 * Video slice 20 (parity §24): SSDP discovery, DLNA renderer picker +
 * transport, tokenised DLNA media-server share, Chromecast/AirPlay
 * browser pickers with honest status. Discovered renderers persist to
 * localStorage so the global toolbar Cast submenu can offer them; the
 * toolbar dispatches `dockflow-video-cast` and this section casts the
 * current file with the auto (fallback-transcode) profile.
 */

export interface CachedRenderer {
  descriptionUrl: string;
  friendlyName: string | null;
  canRender: boolean;
  canBrowse: boolean;
}

const RENDERERS_KEY = 'dockflow.video.renderers';

export function loadCachedRenderers(): CachedRenderer[] {
  try {
    const parsed = JSON.parse(readScopedMirror(RENDERERS_KEY) ?? '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is CachedRenderer =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as CachedRenderer).descriptionUrl === 'string',
    );
  } catch (error) {
    ignoreCaughtError(
      'read cached video cast renderers',
      error,
      'an unreadable renderer cache reads as empty; discovery repopulates it',
    );
    return [];
  }
}

type ProfileId = 'auto' | 'original' | '1080p' | '720p' | '480p' | 'audio';

export function VideoCastSection({
  currentPath,
  onPlayUrl,
}: {
  currentPath: string;
  onPlayUrl: (url: string) => void;
}) {
  const trpc = useTRPC();
  const client = useTRPCClient();
  const queryClient = useQueryClient();
  const [renderers, setRenderers] = useState<CachedRenderer[]>(() => loadCachedRenderers());
  const [selected, setSelected] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [profile, setProfile] = useState<ProfileId>('auto');
  const [volume, setVolume] = useState(50);
  const [seekSec, setSeekSec] = useState(0);

  const library = useQuery({
    queryKey: trpc.video.library.queryKey({}),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.video.library.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const currentItem = (library.data ?? []).find((item) => item.path === currentPath) ?? null;
  const shareStatus = useQuery(trpc.video.dlnaShareStatus.queryOptions());

  const discover = useMutation(
    trpc.video.upnpDiscover.mutationOptions({
      onSuccess: (result) => {
        const found: CachedRenderer[] = result.devices.map((device) => ({
          descriptionUrl: device.descriptionUrl,
          friendlyName: device.friendlyName,
          canRender: device.canRender,
          canBrowse: device.canBrowse,
        }));
        setRenderers(found);
        writeScopedMirror(RENDERERS_KEY, JSON.stringify(found));
        const firstRenderer = found.find((device) => device.canRender);
        if (firstRenderer) setSelected(firstRenderer.descriptionUrl);
        toast.add({
          title: result.note ?? `Found ${found.length} UPnP device(s)`,
        });
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const browse = useMutation(
    trpc.video.upnpBrowse.mutationOptions({
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const play = useMutation(
    trpc.video.rendererPlay.mutationOptions({
      onSuccess: (result) =>
        toast.add({
          title: `Casting ${result.title} to ${result.renderer ?? 'renderer'} (${result.mode}, ${result.profile})`,
        }),
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const control = useMutation(
    trpc.video.rendererControl.mutationOptions({
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const shareCreate = useMutation(
    trpc.video.dlnaShareCreate.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries({ queryKey: [['video']] }),
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const shareRevoke = useMutation(
    trpc.video.dlnaShareRevoke.mutationOptions({
      onSuccess: () => void queryClient.invalidateQueries({ queryKey: [['video']] }),
      onError: (error) => toast.add({ title: error.message }),
    }),
  );

  const castCurrent = useCallback(
    (descriptionUrl: string) => {
      if (!currentItem) {
        toast.add({
          title: 'Open a library file first; casting uses the library item metadata.',
        });
        return;
      }
      play.mutate({
        descriptionUrl,
        libraryItemId: currentItem.id,
        mediaUrl: null,
        title: null,
        profile,
        origin: window.location.origin,
      });
    },
    [currentItem, play, profile],
  );

  // Global-toolbar Cast submenu → cast current file to that renderer.
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ descriptionUrl?: string }>).detail;
      if (detail?.descriptionUrl) {
        setSelected(detail.descriptionUrl);
        castCurrent(detail.descriptionUrl);
      }
    };
    window.addEventListener('dockflow-video-cast', listener);
    return () => window.removeEventListener('dockflow-video-cast', listener);
  }, [castCurrent]);

  const videoElement = () =>
    document.querySelector<HTMLVideoElement>('video[data-dockflow-video="true"]');
  const remotePlayback = () =>
    (videoElement() as (HTMLVideoElement & { remote?: { prompt: () => Promise<void> } }) | null)
      ?.remote;
  const airPlayPicker = () =>
    (videoElement() as (HTMLVideoElement & { webkitShowPlaybackTargetPicker?: () => void }) | null)
      ?.webkitShowPlaybackTargetPicker;

  const activeUrl = selected || manualUrl.trim();
  const shareUrl = shareStatus.data?.devicePath
    ? `${window.location.origin}${shareStatus.data.devicePath}`
    : null;

  return (
    <section>
      <h3 className="mb-1 flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <Cast className="size-4" /> Cast &amp; DLNA
      </h3>
      <div className="flex flex-col gap-1 text-xs">
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={discover.isPending}
            onClick={() => discover.mutate({ timeoutMs: 3000 })}
          >
            <Radio /> Discover devices
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!remotePlayback()}
            onClick={() =>
              void remotePlayback()
                ?.prompt()
                .catch((error: unknown) =>
                  toast.add({
                    title: error instanceof Error ? error.message : 'Chromecast prompt failed',
                  }),
                )
            }
          >
            <Tv /> Chromecast
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!airPlayPicker()}
            onClick={() => airPlayPicker()?.call(videoElement())}
          >
            AirPlay
          </Button>
        </div>
        <p className="text-muted-foreground">
          {remotePlayback()
            ? 'Chromecast: browser Remote Playback is available for the current media.'
            : CAST_STATUS.chromecast}
        </p>
        <p className="text-muted-foreground">
          {airPlayPicker()
            ? 'AirPlay: target picker available for the current media.'
            : CAST_STATUS.airplay}
        </p>

        {renderers.length > 0 ? (
          <label className="flex items-center gap-1">
            <span className="w-28 shrink-0">Renderer</span>
            <ChoiceSelect
              className="min-w-0 flex-1 rounded border bg-transparent p-1"
              aria-label="DLNA renderer"
              value={selected}
              onValueChange={(event) => setSelected(event)}
            >
              <option value="">Choose a device…</option>
              {renderers.map((device) => (
                <option key={device.descriptionUrl} value={device.descriptionUrl}>
                  {device.friendlyName ?? device.descriptionUrl}
                  {device.canRender ? ' (renderer)' : ''}
                  {device.canBrowse ? ' (server)' : ''}
                </option>
              ))}
            </ChoiceSelect>
          </label>
        ) : null}
        <Input
          value={manualUrl}
          onChange={(event) => setManualUrl(event.target.value)}
          placeholder="…or paste a device description URL"
          aria-label="Device description URL"
        />
        <label className="flex items-center gap-1">
          <span className="w-28 shrink-0">Profile</span>
          <ChoiceSelect
            className="min-w-0 flex-1 rounded border bg-transparent p-1"
            aria-label="Renderer transcode profile"
            value={profile}
            onValueChange={(event) => setProfile(event as ProfileId)}
          >
            <option value="auto">Auto (direct, else transcode fallback)</option>
            {RENDERER_PROFILES.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={!activeUrl || !currentItem || play.isPending}
            onClick={() => castCurrent(activeUrl)}
          >
            <Play /> Cast current file
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!activeUrl || browse.isPending}
            onClick={() => browse.mutate({ descriptionUrl: activeUrl, objectId: '0' })}
          >
            Browse server
          </Button>
        </div>
        {play.data ? <p className="text-muted-foreground">{play.data.reason}</p> : null}
        {browse.data ? (
          <div>
            <p className="text-muted-foreground">
              {browse.data.device.friendlyName ?? 'UPnP device'}
              {browse.data.note ? ` · ${browse.data.note}` : ''}
            </p>
            {browse.data.items.map((item) =>
              item.kind === 'container' ? (
                <Button
                  variant="row"
                  size="sm"
                  key={item.id}
                  type="button"
                  className="block w-full truncate text-start hover:bg-accent"
                  onClick={() => browse.mutate({ descriptionUrl: activeUrl, objectId: item.id })}
                >
                  {item.title}
                  {item.childCount != null ? ` (${item.childCount})` : ''}
                </Button>
              ) : item.resourceUrl ? (
                <Button
                  variant="row"
                  size="sm"
                  key={item.id}
                  type="button"
                  className="block w-full truncate text-start hover:bg-accent"
                  onClick={() => onPlayUrl(item.resourceUrl as string)}
                >
                  {item.title}
                </Button>
              ) : (
                <p key={item.id} className="truncate">
                  {item.title}
                </p>
              ),
            )}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={!activeUrl || control.isPending}
            onClick={() =>
              control.mutate({ descriptionUrl: activeUrl, action: 'pause', seekSec: 0, volume })
            }
          >
            <Pause /> Pause
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!activeUrl || control.isPending}
            onClick={() =>
              control.mutate({ descriptionUrl: activeUrl, action: 'play', seekSec: 0, volume })
            }
          >
            <Play /> Resume
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!activeUrl || control.isPending}
            onClick={() =>
              control.mutate({ descriptionUrl: activeUrl, action: 'stop', seekSec: 0, volume })
            }
          >
            <Square /> Stop
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!activeUrl || control.isPending}
            onClick={() =>
              control.mutate({ descriptionUrl: activeUrl, action: 'status', seekSec: 0, volume })
            }
          >
            Status
          </Button>
        </div>
        <div className="flex items-center gap-1">
          <span className="w-28 shrink-0">Seek (seconds)</span>
          <NumericInput
            id="video-cast-seek"
            min={0}
            step={0.1}
            value={seekSec}
            aria-label="Renderer seek seconds"
            onChange={setSeekSec}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={!activeUrl || control.isPending}
            onClick={() =>
              control.mutate({ descriptionUrl: activeUrl, action: 'seek', seekSec, volume })
            }
          >
            Seek
          </Button>
        </div>
        <label className="flex items-center gap-1">
          <Volume2 className="size-4 shrink-0" />
          <input
            type="range"
            min={0}
            max={100}
            value={volume}
            aria-label="Renderer volume"
            className="min-w-0 flex-1"
            onChange={(event) => setVolume(Number(event.target.value))}
          />
          <span className="tabular-nums">{volume}</span>
          <Button
            size="sm"
            variant="outline"
            disabled={!activeUrl || control.isPending}
            onClick={() =>
              control.mutate({ descriptionUrl: activeUrl, action: 'volume', seekSec: 0, volume })
            }
          >
            Set
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!activeUrl || control.isPending}
            onClick={() =>
              control.mutate({ descriptionUrl: activeUrl, action: 'mute', seekSec: 0, volume })
            }
          >
            <VolumeX /> Mute
          </Button>
        </label>
        {control.data ? (
          <p className="text-muted-foreground">
            {control.data.renderer ?? 'Renderer'}: {control.data.transport.state ?? 'unknown'}
            {control.data.position.positionSec != null
              ? ` · ${control.data.position.positionSec}s`
              : ''}
            {control.data.position.durationSec != null
              ? ` / ${control.data.position.durationSec}s`
              : ''}
            {control.data.volume != null ? ` · volume ${control.data.volume}` : ''}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-1">
          {shareStatus.data?.active ? (
            <Button
              size="sm"
              variant="outline"
              disabled={shareRevoke.isPending}
              onClick={() => shareRevoke.mutate()}
            >
              Revoke DLNA share
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={shareCreate.isPending}
              onClick={() => shareCreate.mutate({ ttlHours: 24 })}
            >
              Share library over DLNA (24 h)
            </Button>
          )}
        </div>
        {shareUrl ? (
          <p className="break-all text-muted-foreground">
            Device description: {shareUrl} (expires {shareStatus.data?.expiresAt})
          </p>
        ) : null}
        <p className="text-muted-foreground">{CAST_STATUS.dlnaServer}</p>
      </div>
    </section>
  );
}

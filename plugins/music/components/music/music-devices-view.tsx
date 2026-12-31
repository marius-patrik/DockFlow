import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { isWirelessOutput } from '@dockflow/lib/is-wireless-output';
import type { MusicDeviceKind } from '@dockflow/plugin-music/functions/music-devices';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Car,
  Monitor,
  MonitorSmartphone,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Smartphone,
  Tablet,
  Trash2,
  Tv,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getMusicHost } from '../music-host/get-music-host';

/**
 * Music slice 18: Devices & remote control view — every signed-in
 * client heartbeating to the Connect registry, remote transport +
 * volume per device, playback transfer between devices, rename /
 * forget, and a large-target car mode for this device.
 */

function kindIcon(kind: MusicDeviceKind) {
  switch (kind) {
    case 'phone':
      return Smartphone;
    case 'tablet':
      return Tablet;
    case 'tv':
      return Tv;
    case 'desktop':
      return Monitor;
    default:
      return MonitorSmartphone;
  }
}

function formatClock(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function MusicDevicesView(props: {
  deviceId: string;
  deviceName: string;
  onRename: (name: string) => void;
  nowTitle: string;
  nowArtist: string;
  playing: boolean;
  onLocalToggle: () => void;
  onLocalNext: () => void;
  onLocalPrevious: () => void;
  onTransfer: (sourceDeviceId: string, targetDeviceId: string) => void;
}) {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const queryClient = useQueryClient();
  const devices = useQuery({
    ...trpc.music.devices.queryOptions(),
    refetchInterval: 4000,
  });
  const command = useMutation(trpc.music.deviceCommand.mutationOptions());
  const forget = useMutation(trpc.music.deviceForget.mutationOptions());
  const [nameDraft, setNameDraft] = useState(props.deviceName);
  const [carMode, setCarMode] = useState(false);

  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: trpc.music.devices.queryKey() });

  const send = (targetDeviceId: string, cmd: Record<string, unknown>) => {
    command.mutate(
      { fromDeviceId: props.deviceId, targetDeviceId, command: cmd },
      {
        onSuccess: (result) => {
          if (!result.online) toast.add({ type: 'info', title: t('music.devicesQueuedOffline') });
          invalidate();
        },
        onError: (error) => toast.add({ type: 'error', title: error.message }),
      },
    );
  };

  if (carMode) {
    return (
      <div className="flex flex-col items-center gap-6 py-8">
        <p className="max-w-full truncate text-2xl font-semibold">
          {props.nowTitle || t('music.devicesNothingPlaying')}
        </p>
        <p className="text-lg text-muted-foreground">{props.nowArtist}</p>
        <div className="flex items-center gap-6">
          <Button
            variant="plain"
            size="none"
            type="button"
            aria-label={t('music.previous')}
            className="rounded-full border p-6"
            onClick={props.onLocalPrevious}
          >
            <SkipBack className="size-10" />
          </Button>
          <Button
            variant="secondary"
            size="default"
            type="button"
            aria-label={props.playing ? t('music.devicesPause') : t('music.devicesPlay')}
            className="rounded-full border bg-muted p-8"
            onClick={props.onLocalToggle}
          >
            {props.playing ? <Pause className="size-14" /> : <Play className="size-14" />}
          </Button>
          <Button
            variant="plain"
            size="none"
            type="button"
            aria-label={t('music.next')}
            className="rounded-full border p-6"
            onClick={props.onLocalNext}
          >
            <SkipForward className="size-10" />
          </Button>
        </div>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="rounded-md border px-4 py-2 text-base"
          onClick={() => setCarMode(false)}
        >
          {t('music.devicesExitCarMode')}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{t('music.devices')}</h2>
        <p className="text-sm text-muted-foreground">{t('music.devicesHint')}</p>
      </div>

      <div className="flex flex-wrap items-end gap-2 rounded-md border p-3">
        <label className="flex flex-col gap-1 text-sm">
          {t('music.devicesThisDevice')}
          <Input
            value={nameDraft}
            onChange={(event) => setNameDraft(event.target.value)}
            className="rounded-md border bg-background px-2 py-1.5 text-sm"
          />
        </label>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="rounded-md border px-3 py-1.5 text-sm"
          onClick={() => {
            props.onRename(nameDraft.trim() || props.deviceName);
            toast.add({ type: 'success', title: t('music.devicesRenamed') });
          }}
        >
          {t('music.devicesRename')}
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm"
          onClick={() => setCarMode(true)}
        >
          <Car className="size-4" /> {t('music.devicesCarMode')}
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        {(devices.data ?? []).map((device) => {
          const Icon = kindIcon(device.kind as MusicDeviceKind);
          const isThis = device.deviceId === props.deviceId;
          const state = device.state;
          return (
            <div key={device.deviceId} className="rounded-md border p-3">
              <div className="flex items-center gap-2">
                <Icon className="size-5 shrink-0" />
                <span className="min-w-0 flex-1 truncate font-medium">
                  {device.name}
                  {isThis ? ` · ${t('music.devicesThisDevice')}` : ''}
                </span>
                <span
                  className={`text-xs ${device.online ? 'text-primary' : 'text-muted-foreground'}`}
                >
                  {device.online ? t('music.devicesOnline') : t('music.devicesOffline')}
                </span>
                {!isThis && (
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    aria-label={t('music.devicesForget')}
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() =>
                      forget.mutate({ deviceId: device.deviceId }, { onSuccess: invalidate })
                    }
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
              <p className="mt-1 truncate text-sm text-muted-foreground">
                {state.title
                  ? `${state.playing ? '▶' : '❚❚'} ${state.artist} — ${state.title} · ${formatClock(state.positionSec)}${state.durationSec ? ` / ${formatClock(state.durationSec)}` : ''}`
                  : t('music.devicesNothingPlaying')}
                {state.queueLength > 0
                  ? ` · ${t('music.queue')} ${state.queueIndex + 1}/${state.queueLength}`
                  : ''}
                {state.outputLabel
                  ? ` · ${state.outputLabel}${isWirelessOutput(state.outputLabel) ? ` (${t('music.devicesWireless')})` : ''}`
                  : ''}
              </p>
              {!isThis && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    aria-label={t('music.previous')}
                    className="rounded-md border p-1.5"
                    onClick={() => send(device.deviceId, { type: 'previous' })}
                  >
                    <SkipBack className="size-4" />
                  </Button>
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    aria-label={state.playing ? t('music.devicesPause') : t('music.devicesPlay')}
                    className="rounded-md border p-1.5"
                    onClick={() => send(device.deviceId, { type: 'toggle' })}
                  >
                    {state.playing ? <Pause className="size-4" /> : <Play className="size-4" />}
                  </Button>
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    aria-label={t('music.next')}
                    className="rounded-md border p-1.5"
                    onClick={() => send(device.deviceId, { type: 'next' })}
                  >
                    <SkipForward className="size-4" />
                  </Button>
                  <label className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Volume2 className="size-4" />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      defaultValue={Math.round(state.volume * 100)}
                      aria-label={t('music.devicesVolume')}
                      onChange={(event) =>
                        send(device.deviceId, {
                          type: 'volume',
                          volume: Number(event.target.value) / 100,
                        })
                      }
                    />
                  </label>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
                    onClick={() => props.onTransfer(props.deviceId, device.deviceId)}
                  >
                    {t('music.devicesTransferTo')}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
                    onClick={() => props.onTransfer(device.deviceId, props.deviceId)}
                  >
                    {t('music.devicesTransferHere')}
                  </Button>
                </div>
              )}
            </div>
          );
        })}
        {devices.data?.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('music.devicesEmpty')}</p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t('music.devicesOutputsNote')}</p>
    </div>
  );
}

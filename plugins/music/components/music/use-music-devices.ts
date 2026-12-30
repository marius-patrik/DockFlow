import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { defaultDeviceName } from '@/lib/default-device-name';
import { detectDeviceKind } from '@/lib/detect-device-kind';
import { isMusicDeviceId } from '@/lib/is-music-device-id';
import type { MusicDeviceCommand, MusicDeviceState } from '@/lib/music-devices';
import { useTRPC } from '@/lib/trpc';

export interface MusicDeviceHandlers {
  play: () => void;
  pause: () => void;
  toggle: () => void;
  next: () => void;
  previous: () => void;
  seek: (sec: number) => void;
  volume: (volume: number) => void;
  transfer: (command: MusicDeviceCommand) => void;
  headphonesRemoved: () => void;
}

const DEVICE_ID_KEY = 'dockflow.music.deviceId';
const DEVICE_NAME_KEY = 'dockflow.music.deviceName';

function loadDeviceId(): string {
  const stored = readScopedMirror(DEVICE_ID_KEY);
  if (isMusicDeviceId(stored)) return stored;
  const id = crypto.randomUUID().replaceAll('-', '');
  writeScopedMirror(DEVICE_ID_KEY, id);
  return id;
}

/**
 * Slice 18: this client's Connect presence. Heartbeats playback
 * state to the server registry every few seconds and executes the
 * remote commands other devices (or MCP agents) queued for it.
 * Also watches audio-output changes: if a labelled headphone output
 * disappears mid-playback, playback pauses (where the platform
 * exposes device labels).
 */
export function useMusicDevices(args: {
  enabled: boolean;
  getState: () => MusicDeviceState;
  handlers: MusicDeviceHandlers;
}) {
  const trpc = { music: getMusicHost().useMusicApi() };
  const heartbeat = useMutation(trpc.music.deviceHeartbeat.mutationOptions());
  const [deviceId] = useState(loadDeviceId);
  const [deviceName, setDeviceNameState] = useState(
    () =>
      readScopedMirror(DEVICE_NAME_KEY) ||
      defaultDeviceName(navigator.userAgent, navigator.platform),
  );
  const kind = detectDeviceKind(navigator.userAgent, navigator.platform);
  const stateRef = useRef(args.getState);
  stateRef.current = args.getState;
  const handlersRef = useRef(args.handlers);
  handlersRef.current = args.handlers;
  const nameRef = useRef(deviceName);
  nameRef.current = deviceName;
  const mutateRef = useRef(heartbeat.mutateAsync);
  mutateRef.current = heartbeat.mutateAsync;

  const setDeviceName = useCallback((name: string) => {
    setDeviceNameState(name);
    writeScopedMirror(DEVICE_NAME_KEY, name);
  }, []);

  useEffect(() => {
    if (!args.enabled) return;
    let cancelled = false;
    const beat = async () => {
      try {
        const result = await mutateRef.current({
          deviceId,
          name: nameRef.current,
          kind,
          state: { ...stateRef.current() },
        });
        if (cancelled) return;
        for (const command of result.commands as MusicDeviceCommand[]) {
          const handlers = handlersRef.current;
          switch (command.type) {
            case 'play':
              handlers.play();
              break;
            case 'pause':
              handlers.pause();
              break;
            case 'toggle':
              handlers.toggle();
              break;
            case 'next':
              handlers.next();
              break;
            case 'previous':
              handlers.previous();
              break;
            case 'seek':
              if (command.seekSec != null) handlers.seek(command.seekSec);
              break;
            case 'volume':
              if (command.volume != null) handlers.volume(command.volume);
              break;
            case 'transfer':
              handlers.transfer(command);
              break;
          }
        }
      } catch {
        /* offline / signed out: next heartbeat retries */
      }
    };
    fireAndForget('send music device heartbeat', beat());
    const timer = setInterval(() => void beat(), 4000);
    const onVisible = () => {
      if (!document.hidden) void beat();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [args.enabled, deviceId, kind]);

  // Headphone-removal pause where device labels are exposed.
  useEffect(() => {
    if (!args.enabled || !navigator.mediaDevices?.addEventListener) return;
    let hadHeadphones = false;
    const scan = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const hasHeadphones = devices.some(
          (device) =>
            device.kind === 'audiooutput' && /headphone|airpods|buds|headset/i.test(device.label),
        );
        if (hadHeadphones && !hasHeadphones) handlersRef.current.headphonesRemoved();
        hadHeadphones = hasHeadphones;
      } catch {
        /* labels unavailable */
      }
    };
    fireAndForget('scan music audio devices', scan());
    const onChange = () => void scan();
    navigator.mediaDevices.addEventListener('devicechange', onChange);
    return () => navigator.mediaDevices.removeEventListener('devicechange', onChange);
  }, [args.enabled]);

  return { deviceId, deviceName, setDeviceName, kind };
}

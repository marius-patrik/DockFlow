import { randomUUID } from 'node:crypto';
import { buildTransferPayload } from '@dockflow/client/lib/build-transfer-payload';
import { deviceOnline } from '@dockflow/client/lib/device-online';
import { extrapolatedPositionSec } from '@dockflow/client/lib/extrapolated-position-sec';
import { isMusicDeviceId } from '@dockflow/client/lib/is-music-device-id';
import {
  DEVICE_FORGET_MS,
  MAX_DEVICES_PER_ACCOUNT,
  MAX_QUEUED_COMMANDS,
  type MusicDeviceCommand,
  type MusicDeviceKind,
  type MusicDeviceRecord,
} from '@dockflow/client/lib/music-devices';
import { normalizeDeviceCommand } from '@dockflow/client/lib/normalize-device-command';
import { normalizeDeviceName } from '@dockflow/client/lib/normalize-device-name';
import { normalizeDeviceState } from '@dockflow/client/lib/normalize-device-state';
import { sortDevices } from '@dockflow/client/lib/sort-devices';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Music slice 18: devices & remote control (Connect-style).
 * Per-account in-memory registry: every signed-in client heartbeats
 * its playback state and drains its remote-command queue; any client
 * (or MCP agent) can list devices, remote-control one, or transfer
 * the queue + position between devices. Registry state survives
 * panel close, not API restart (same contract as the analysis
 * queue). Pure logic in `packages/client/src/lib/music-devices.ts`; every procedure
 * auto-projects as an MCP tool.
 */

interface DeviceEntry {
  record: MusicDeviceRecord;
  commands: MusicDeviceCommand[];
}

const registry = new Map<string, Map<string, DeviceEntry>>();

function accountDevices(userId: string): Map<string, DeviceEntry> {
  let devices = registry.get(userId);
  if (!devices) {
    devices = new Map();
    registry.set(userId, devices);
  }
  const cutoff = Date.now() - DEVICE_FORGET_MS;
  for (const [id, entry] of devices) {
    if (entry.record.lastSeenMs < cutoff) devices.delete(id);
  }
  return devices;
}

function publicDevice(entry: DeviceEntry, nowMs: number) {
  const { record } = entry;
  return {
    deviceId: record.deviceId,
    name: record.name,
    kind: record.kind,
    online: deviceOnline(record, nowMs),
    lastSeenMs: record.lastSeenMs,
    state: {
      ...record.state,
      positionSec: extrapolatedPositionSec(record, nowMs),
    },
  };
}

/** Public device list for other music procedures (slice 23 automation). */
export function listMusicDevices(userId: string) {
  const now = Date.now();
  const devices = accountDevices(userId);
  return sortDevices(
    [...devices.values()].map((entry) => entry.record),
    now,
  ).map((record) => publicDevice(devices.get(record.deviceId) as DeviceEntry, now));
}

/**
 * Queue a command for a device from another music procedure.
 * Returns the target summary, or null when the device is unknown.
 */
export function queueMusicDeviceCommand(
  userId: string,
  targetDeviceId: string,
  rawCommand: Record<string, unknown>,
  fromDeviceId = 'automation',
) {
  const devices = accountDevices(userId);
  const target = devices.get(targetDeviceId);
  if (!target) return null;
  const command = normalizeDeviceCommand(rawCommand, {
    id: randomUUID(),
    fromDeviceId,
    createdAtMs: Date.now(),
  });
  if (!command) return null;
  target.commands = [...target.commands.slice(-(MAX_QUEUED_COMMANDS - 1)), command];
  return {
    deviceId: target.record.deviceId,
    name: target.record.name,
    online: deviceOnline(target.record, Date.now()),
  };
}

const deviceIdInput = z.string().refine(isMusicDeviceId, 'Invalid device id');

const queueItemInput = z.object({
  trackId: z.number().int().positive().nullable(),
  title: z.string().max(300),
  artist: z.string().max(300),
  artworkUrl: z.string().max(2048).nullable(),
  url: z.string().max(4096).nullable(),
  durationMs: z.number().nonnegative().nullable(),
});

export const musicDeviceProcedures = {
  /** Register/refresh this client and drain its remote commands. */
  deviceHeartbeat: protectedProcedure
    .input(
      z.object({
        deviceId: deviceIdInput,
        name: z.string().max(60),
        kind: z.enum(['browser', 'desktop', 'phone', 'tablet', 'tv', 'unknown']),
        state: z.record(z.string(), z.unknown()),
      }),
    )
    .mutation(({ ctx, input }) => {
      const devices = accountDevices(ctx.session.user.id);
      const now = Date.now();
      const existing = devices.get(input.deviceId);
      if (!existing && devices.size >= MAX_DEVICES_PER_ACCOUNT) {
        // Evict the stalest offline device to make room.
        const stale = [...devices.values()]
          .filter((entry) => !deviceOnline(entry.record, now))
          .sort((a, b) => a.record.lastSeenMs - b.record.lastSeenMs)[0];
        if (!stale) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Too many devices' });
        }
        devices.delete(stale.record.deviceId);
      }
      const record: MusicDeviceRecord = {
        deviceId: input.deviceId,
        name: normalizeDeviceName(input.name, existing?.record.name ?? 'Dockflow device'),
        kind: input.kind as MusicDeviceKind,
        firstSeenMs: existing?.record.firstSeenMs ?? now,
        lastSeenMs: now,
        state: normalizeDeviceState(input.state),
      };
      const commands = existing?.commands ?? [];
      devices.set(input.deviceId, { record, commands: [] });
      return { serverTimeMs: now, commands };
    }),

  devices: protectedProcedure.query(({ ctx }) => {
    const now = Date.now();
    const devices = accountDevices(ctx.session.user.id);
    return sortDevices(
      [...devices.values()].map((entry) => entry.record),
      now,
    ).map((record) => publicDevice(devices.get(record.deviceId) as DeviceEntry, now));
  }),

  /** Queue a remote-control command for another (or this) device. */
  deviceCommand: protectedProcedure
    .input(
      z.object({
        fromDeviceId: deviceIdInput,
        targetDeviceId: deviceIdInput,
        command: z.record(z.string(), z.unknown()),
      }),
    )
    .mutation(({ ctx, input }) => {
      const devices = accountDevices(ctx.session.user.id);
      const target = devices.get(input.targetDeviceId);
      if (!target) throw new TRPCError({ code: 'NOT_FOUND', message: 'Device not found' });
      const command = normalizeDeviceCommand(input.command, {
        id: randomUUID(),
        fromDeviceId: input.fromDeviceId,
        createdAtMs: Date.now(),
      });
      if (!command) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid command' });
      target.commands = [...target.commands.slice(-(MAX_QUEUED_COMMANDS - 1)), command];
      return { queued: true, online: deviceOnline(target.record, Date.now()) };
    }),

  /**
   * Transfer playback: the source device's queue is read from its
   * persisted queue shape supplied by the caller (the panel owns it),
   * position is extrapolated from the source heartbeat, the target
   * receives a transfer command and the source is paused.
   */
  transferPlayback: protectedProcedure
    .input(
      z.object({
        fromDeviceId: deviceIdInput,
        sourceDeviceId: deviceIdInput,
        targetDeviceId: deviceIdInput,
        queue: z.object({
          items: z.array(queueItemInput).min(1).max(5000),
          currentIndex: z.number().int().min(0),
          contextLabel: z.string().max(200),
          shuffle: z.boolean(),
          repeat: z.enum(['off', 'all', 'one']),
        }),
      }),
    )
    .mutation(({ ctx, input }) => {
      if (input.sourceDeviceId === input.targetDeviceId) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Source and target are the same' });
      }
      const devices = accountDevices(ctx.session.user.id);
      const source = devices.get(input.sourceDeviceId);
      const target = devices.get(input.targetDeviceId);
      if (!source || !target) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Device not found' });
      }
      const now = Date.now();
      const transfer = buildTransferPayload({
        queue: input.queue,
        record: source.record,
        nowMs: now,
      });
      if (!transfer) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Nothing to transfer' });
      const command = normalizeDeviceCommand(
        { type: 'transfer', transfer },
        { id: randomUUID(), fromDeviceId: input.fromDeviceId, createdAtMs: now },
      );
      if (!command) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid transfer' });
      target.commands = [...target.commands.slice(-(MAX_QUEUED_COMMANDS - 1)), command];
      const pause = normalizeDeviceCommand(
        { type: 'pause' },
        { id: randomUUID(), fromDeviceId: input.fromDeviceId, createdAtMs: now },
      );
      if (pause) {
        source.commands = [...source.commands.slice(-(MAX_QUEUED_COMMANDS - 1)), pause];
      }
      return {
        transferred: true,
        positionSec: transfer.positionSec,
        targetOnline: deviceOnline(target.record, now),
      };
    }),

  deviceForget: protectedProcedure
    .input(z.object({ deviceId: deviceIdInput }))
    .mutation(({ ctx, input }) => {
      const devices = accountDevices(ctx.session.user.id);
      return { forgotten: devices.delete(input.deviceId) };
    }),
};

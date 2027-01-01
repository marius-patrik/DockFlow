import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { applyWatchCommand } from '@dockflow/client/lib/apply-watch-command';
import { buildSapPacket } from '@dockflow/client/lib/build-sap-packet';
import { buildSdp } from '@dockflow/client/lib/build-sdp';
import { hardwareEncoderStatus } from '@dockflow/client/lib/hardware-encoder-status';
import { normalizeRoomCode } from '@dockflow/client/lib/normalize-room-code';
import { parseSoutDestination } from '@dockflow/client/lib/parse-sout-destination';
import { projectedWatchPosition } from '@dockflow/client/lib/projected-watch-position';
import { validateWatchAgent } from '@dockflow/client/lib/validate-watch-agent';
import { SOUT_DESTINATION_KINDS, type WatchState } from '@dockflow/client/lib/video-sout';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { hostProcedure, protectedProcedure } from './procedure';

/** Video slice 19 (.agents/requirements/video-sout-watch.md): sout catalogue
 * (destination kinds, SAP defaults, hardware-encoder status),
 * SAP/SDP preview without sending, and watch-together rooms built
 * on the sout surface. Rooms are in-memory with a 6 h expiry, the
 * same posture as sout jobs; the host's tokenised HLS URL rides
 * along so guests can actually watch. All procedures auto-MCP. */

const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
export const SAP_GROUP = '224.2.127.254';
export const SAP_PORT = 9875;

export function localOriginIp(): string {
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) return entry.address;
    }
  }
  return '127.0.0.1';
}

interface WatchParticipant {
  userId: string;
  name: string;
  role: 'host' | 'guest';
  lastSeenMs: number;
}

interface WatchChatMessage {
  id: string;
  userId: string;
  name: string;
  text: string;
  atMs: number;
}

interface WatchRoom {
  code: string;
  hostUserId: string;
  state: WatchState;
  participants: Map<string, WatchParticipant>;
  chat: WatchChatMessage[];
  expiresAtMs: number;
}

const rooms = new Map<string, WatchRoom>();
const ROOM_TTL_MS = 6 * 3600_000;
const PARTICIPANT_STALE_MS = 30_000;

function pruneRooms(nowMs: number) {
  for (const [code, room] of rooms) if (room.expiresAtMs < nowMs) rooms.delete(code);
}

function roomByCode(code: string): WatchRoom {
  pruneRooms(Date.now());
  const room = rooms.get(normalizeRoomCode(code));
  if (!room) throw new TRPCError({ code: 'NOT_FOUND', message: 'Watch room not found or expired' });
  return room;
}

function publicRoom(room: WatchRoom, nowMs: number) {
  return {
    code: room.code,
    hostUserId: room.hostUserId,
    state: room.state,
    projectedPositionSec: projectedWatchPosition(room.state, nowMs),
    serverNowMs: nowMs,
    participants: [...room.participants.values()]
      .filter((p) => nowMs - p.lastSeenMs <= PARTICIPANT_STALE_MS || p.role === 'host')
      .map(({ userId, name, role }) => ({ userId, name, role })),
    chat: room.chat.slice(-50),
    expiresAt: new Date(room.expiresAtMs).toISOString(),
  };
}

function touch(room: WatchRoom, user: { id: string; name?: string | null }) {
  const existing = room.participants.get(user.id);
  room.participants.set(user.id, {
    userId: user.id,
    name: user.name?.trim() || existing?.name || 'Viewer',
    role: user.id === room.hostUserId ? 'host' : 'guest',
    lastSeenMs: Date.now(),
  });
}

const commandInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('play') }),
  z.object({ kind: z.literal('pause') }),
  z.object({ kind: z.literal('seek'), positionSec: z.number().min(0).max(86_400) }),
  z.object({ kind: z.literal('rate'), rate: z.number().min(0.25).max(4) }),
  z.object({
    kind: z.literal('title'),
    title: z.string().min(1).max(300),
    path: z.string().max(1024).optional(),
    durationSec: z.number().positive().max(86_400).nullable().optional(),
  }),
]);

export const videoSoutProcedures = {
  soutCatalogue: protectedProcedure.query(async () => {
    // ffmpeg is an optional host tool: a server without it still
    // serves the catalogue (encoders unavailable), never a 500 that
    // breaks the Video panel (CI headless, 2026-12-29).
    let encodersText = '';
    let ffmpegAvailable = true;
    try {
      const proc = Bun.spawn([FFMPEG, '-hide_banner', '-encoders'], {
        stdout: 'pipe',
        stderr: 'ignore',
      });
      encodersText = await new Response(proc.stdout as ReadableStream).text();
      await proc.exited;
    } catch (error) {
      ignoreCaughtError(
        'sout catalogue in video sout',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      ffmpegAvailable = false;
    }
    const devicePresent = existsSync('/dev/dri');
    return {
      destinationKinds: SOUT_DESTINATION_KINDS,
      pushSchemes: ['rtmp', 'rtmps', 'srt', 'udp', 'rtp'],
      progressiveHttp: 'tokenised /api/video/sout/<token>/stream.ts (MPEG-TS, Range when done)',
      duplicateOutput: 'tee muxer: primary + recording + push in one encode, onfail=ignore',
      sap: { group: SAP_GROUP, port: SAP_PORT, intervalSec: 30 },
      ttl: 'udp/rtp only, 1-255',
      hardwareEncoders: hardwareEncoderStatus(encodersText, devicePresent),
      gpuDevicePresent: devicePresent,
      ffmpegAvailable,
    };
  }),
  sapPreview: protectedProcedure
    .input(
      z.object({
        url: z.string().min(1).max(2048),
        name: z.string().max(200).default('Dockflow stream'),
        ttl: z.number().int().min(1).max(255).nullable().default(null),
      }),
    )
    .query(({ input }) => {
      const parsed = parseSoutDestination(input.url);
      if (!parsed.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: parsed.reason });
      const { destination } = parsed;
      const sdp = buildSdp({
        name: input.name,
        host: destination.host,
        port: destination.port ?? 5004,
        originIp: localOriginIp(),
        ttl: input.ttl,
      });
      const packet = buildSapPacket({ sdp, originIp: localOriginIp() });
      return {
        destination,
        sdp,
        packetBytes: packet.length,
        announceTo: `${SAP_GROUP}:${SAP_PORT}`,
        multicast: destination.multicast,
        note: destination.multicast
          ? 'SAP announcement applies to this multicast destination'
          : 'SAP announcement only applies to multicast udp/rtp destinations',
      };
    }),
  watchRoomCreate: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        title: z.string().min(1).max(300),
        streamUrl: z.string().max(2048).nullable().default(null),
        durationSec: z.number().positive().max(86_400).nullable().default(null),
      }),
    )
    .mutation(({ ctx, input }) => {
      pruneRooms(Date.now());
      let code = '';
      do {
        code = randomBytes(6)
          .toString('base64url')
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 8)
          .padEnd(8, '0');
      } while (rooms.has(code));
      const nowMs = Date.now();
      const room: WatchRoom = {
        code,
        hostUserId: ctx.session.user.id,
        state: {
          title: input.title,
          path: input.path,
          streamUrl: input.streamUrl,
          playing: false,
          positionSec: 0,
          rate: 1,
          durationSec: input.durationSec,
          revision: 1,
          updatedAtMs: nowMs,
        },
        participants: new Map(),
        chat: [],
        expiresAtMs: nowMs + ROOM_TTL_MS,
      };
      rooms.set(code, room);
      touch(room, ctx.session.user);
      return publicRoom(room, nowMs);
    }),
  watchRoomJoin: protectedProcedure
    .input(z.object({ code: z.string().min(4).max(32) }))
    .mutation(({ ctx, input }) => {
      const room = roomByCode(input.code);
      touch(room, ctx.session.user);
      return publicRoom(room, Date.now());
    }),
  watchRoomState: protectedProcedure
    .input(z.object({ code: z.string().min(4).max(32) }))
    .query(({ ctx, input }) => {
      const room = roomByCode(input.code);
      if (room.participants.has(ctx.session.user.id)) touch(room, ctx.session.user);
      return publicRoom(room, Date.now());
    }),
  watchRoomCommand: protectedProcedure
    .input(z.object({ code: z.string().min(4).max(32), command: commandInput }))
    .mutation(({ ctx, input }) => {
      const room = roomByCode(input.code);
      if (room.hostUserId !== ctx.session.user.id)
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the room host controls playback' });
      room.state = applyWatchCommand(room.state, input.command, Date.now());
      touch(room, ctx.session.user);
      return publicRoom(room, Date.now());
    }),
  watchRoomAgent: protectedProcedure
    .input(z.object({ code: z.string().min(4).max(32), text: z.string().min(1).max(500) }))
    .mutation(({ ctx, input }) => {
      const room = roomByCode(input.code);
      if (!room.participants.has(ctx.session.user.id))
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Join the room before chatting' });
      const text = validateWatchAgent(input.text);
      if (!text) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Empty message' });
      room.chat.push({
        id: randomUUID(),
        userId: ctx.session.user.id,
        name: ctx.session.user.name?.trim() || 'Viewer',
        text,
        atMs: Date.now(),
      });
      room.chat = room.chat.slice(-200);
      touch(room, ctx.session.user);
      return publicRoom(room, Date.now());
    }),
  watchRoomLeave: protectedProcedure
    .input(z.object({ code: z.string().min(4).max(32) }))
    .mutation(({ ctx, input }) => {
      const room = roomByCode(input.code);
      if (room.hostUserId === ctx.session.user.id) rooms.delete(room.code);
      else room.participants.delete(ctx.session.user.id);
      return { left: true, roomClosed: room.hostUserId === ctx.session.user.id };
    }),
};

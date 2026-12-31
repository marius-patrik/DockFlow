import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { buildAutomationEvent } from '@dockflow/client/lib/build-automation-event';
import { evaluateSmartPlaylist } from '@dockflow/client/lib/evaluate-smart-playlist';
import { parseSmartPlaylistRequest } from '@dockflow/client/lib/parse-smart-playlist-request';
import { summariseNowPlaying } from '@dockflow/client/lib/summarise-now-playing';
import { validateWebhookUrl } from '@dockflow/client/lib/validate-webhook-url';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import {
  MUSIC_AUTOMATION_EVENTS,
  type MusicAutomationEvent,
  type MusicAutomationEventType,
} from '@dockflow/plugin-music/functions/music-automation';
import { TRPCError } from '@trpc/server';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { musicPlaylists, musicQueue, musicTracks } from './db/schema';
import { fetchUpstreamStream } from './fetch-upstream';
import { listMusicDevices } from './list-music-devices';
import { enrichedLibraryTracks } from './music/enriched-library-tracks';
import { hostProcedure, protectedProcedure } from './procedure';
import { queueMusicDeviceCommand } from './queue-music-device-command';
import { requireDb } from './require-db';

/**
 * Music slice 23: MCP & automation (.agents/requirements/music-mcp-automation.md).
 * Agent-grade playback control, natural-language smart playlists and
 * webhook hooks over the same procedures the panel uses; every
 * procedure auto-projects as an MCP tool. Webhook subscriptions and
 * recent deliveries persist per account as JSON under
 * data/music/automation/ (no schema change).
 */

interface AutomationHook {
  id: string;
  name: string;
  url: string;
  events: MusicAutomationEventType[];
  secret: string;
  createdAt: string;
}

interface DeliveryRecord {
  eventId: string;
  hookId: string;
  type: MusicAutomationEventType;
  status: 'delivered' | 'failed';
  httpStatus: number | null;
  error: string;
  attemptedAt: string;
}

interface AutomationState {
  hooks: AutomationHook[];
  events: MusicAutomationEvent[];
  deliveries: DeliveryRecord[];
}

const MAX_HOOKS = 20;
const MAX_EVENTS = 50;
const RETRY_DELAYS_MS = [30_000, 300_000];

function statePath(userId: string): string {
  const safe = userId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 128);
  return join(process.cwd(), 'data', 'music', 'automation', `${safe}.json`);
}

async function loadState(userId: string): Promise<AutomationState> {
  try {
    const parsed = JSON.parse(
      await readFile(statePath(userId), 'utf8'),
    ) as Partial<AutomationState>;
    return {
      hooks: Array.isArray(parsed.hooks) ? parsed.hooks.slice(0, MAX_HOOKS) : [],
      events: Array.isArray(parsed.events) ? parsed.events.slice(0, MAX_EVENTS) : [],
      deliveries: Array.isArray(parsed.deliveries) ? parsed.deliveries.slice(0, MAX_EVENTS) : [],
    };
  } catch (error) {
    ignoreCaughtError(
      'load state in music automation',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return { hooks: [], events: [], deliveries: [] };
  }
}

async function saveState(userId: string, state: AutomationState): Promise<void> {
  const path = statePath(userId);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(state, null, 2));
}

function publicHook(hook: AutomationHook) {
  return {
    id: hook.id,
    name: hook.name,
    url: hook.url,
    events: hook.events,
    hasSecret: hook.secret.length > 0,
    createdAt: hook.createdAt,
  };
}

async function deliver(
  userId: string,
  hook: AutomationHook,
  event: MusicAutomationEvent,
  attempt: number,
): Promise<void> {
  const body = JSON.stringify(event);
  let record: DeliveryRecord;
  try {
    const response = await fetchUpstreamStream(hook.url, {
      method: 'POST',
      followRedirects: false,
      timeoutMs: 5000,
      // Hooks are the account's own endpoints (home automation on the
      // LAN/loopback included); metadata/link-local stay blocked.
      policy: { allowPrivateNetwork: true, allowLoopback: true },
      headers: [
        ['content-type', 'application/json'],
        ['x-dockflow-event', event.type],
        ['x-dockflow-delivery', event.id],
        ...(hook.secret
          ? ([
              [
                'x-dockflow-signature',
                `sha256=${createHmac('sha256', hook.secret).update(body).digest('hex')}`,
              ],
            ] as [string, string][])
          : []),
      ],
      body: new TextEncoder().encode(body),
    });
    await response.body?.cancel().catch((error: unknown) => {
      ignoreCaughtError(
        'deliver in music automation',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
    const ok = response.status >= 200 && response.status < 300;
    record = {
      eventId: event.id,
      hookId: hook.id,
      type: event.type,
      status: ok ? 'delivered' : 'failed',
      httpStatus: response.status,
      error: ok ? '' : `HTTP ${response.status}`,
      attemptedAt: new Date().toISOString(),
    };
  } catch (error) {
    record = {
      eventId: event.id,
      hookId: hook.id,
      type: event.type,
      status: 'failed',
      httpStatus: null,
      error: error instanceof Error ? error.message.slice(0, 300) : 'Delivery failed',
      attemptedAt: new Date().toISOString(),
    };
  }
  const state = await loadState(userId);
  state.deliveries = [record, ...state.deliveries].slice(0, MAX_EVENTS);
  await saveState(userId, state).catch((error: unknown) => {
    reportCaughtError('deliver in music automation', error);
  });
  if (record.status === 'failed' && attempt < RETRY_DELAYS_MS.length) {
    const timer = setTimeout(
      () => void deliver(userId, hook, event, attempt + 1),
      RETRY_DELAYS_MS[attempt],
    );
    timer.unref?.();
  }
}

/** Emit an automation event to every subscribed hook (fire-and-forget). */
export function emitMusicAutomationEvent(
  userId: string,
  type: MusicAutomationEventType,
  data: Record<string, unknown>,
): void {
  void (async () => {
    const state = await loadState(userId);
    const event = buildAutomationEvent(type, data, randomUUID());
    state.events = [event, ...state.events].slice(0, MAX_EVENTS);
    await saveState(userId, state);
    for (const hook of state.hooks.filter((entry) => entry.events.includes(type))) {
      fireAndForget('deliver in music automation', deliver(userId, hook, event, 0));
    }
  })().catch((error: unknown) => {
    reportCaughtError('emit music automation event in music automation', error);
  });
}

async function queueRow(userId: string) {
  const db = requireDb();
  const [row] = await db.select().from(musicQueue).where(eq(musicQueue.userId, userId)).limit(1);
  return row ?? null;
}

function pickDevice(userId: string, deviceId?: string) {
  const devices = listMusicDevices(userId);
  if (deviceId) return devices.find((device) => device.deviceId === deviceId) ?? null;
  return (
    devices.find((device) => device.online) ??
    [...devices].sort((a, b) => b.lastSeenMs - a.lastSeenMs)[0] ??
    null
  );
}

const eventTypeInput = z.enum(MUSIC_AUTOMATION_EVENTS);

export const musicAutomationProcedures = {
  /** Now playing + queue + device state (MCP resource backing). */
  nowPlaying: protectedProcedure.query(async ({ ctx }) => {
    const row = await queueRow(ctx.session.user.id);
    const devices = listMusicDevices(ctx.session.user.id);
    const queue = row
      ? {
          items: row.items as Array<{ trackId: number | null; title: string; artist: string }>,
          currentIndex: row.currentIndex,
          contextLabel: row.contextLabel,
          shuffle: row.shuffle,
          repeat: row.repeat,
        }
      : null;
    return { ...summariseNowPlaying(queue, devices), devices };
  }),

  /** Play/pause/skip/seek/volume on a device (agent playback control). */
  playbackControl: protectedProcedure
    .input(
      z.object({
        action: z.enum(['play', 'pause', 'toggle', 'next', 'previous', 'seek', 'volume']),
        deviceId: z.string().max(64).optional(),
        positionSec: z.number().min(0).max(86_400).optional(),
        volume: z.number().min(0).max(1).optional(),
      }),
    )
    .mutation(({ ctx, input }) => {
      const device = pickDevice(ctx.session.user.id, input.deviceId);
      if (!device) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'No music device yet — open Music on a client first',
        });
      }
      const command: Record<string, unknown> = { type: input.action };
      if (input.action === 'seek') command.seekSec = input.positionSec ?? 0;
      if (input.action === 'volume') command.volume = input.volume ?? 1;
      const queued = queueMusicDeviceCommand(ctx.session.user.id, device.deviceId, command);
      if (!queued) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid command' });
      return { queued: true, action: input.action, device: queued };
    }),

  /** Queue owned tracks (by id or library search) and start playback. */
  playTracks: protectedProcedure
    .input(
      z.object({
        trackIds: z.array(z.number().int().positive()).max(500).default([]),
        query: z.string().max(200).default(''),
        limit: z.number().int().min(1).max(100).default(25),
        mode: z.enum(['replace', 'next', 'append']).default('replace'),
        deviceId: z.string().max(64).optional(),
        contextLabel: z.string().max(200).default('Automation'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const userId = ctx.session.user.id;
      let tracks: Array<typeof musicTracks.$inferSelect>;
      if (input.trackIds.length) {
        const rows = await db
          .select()
          .from(musicTracks)
          .where(and(eq(musicTracks.userId, userId), inArray(musicTracks.id, input.trackIds)));
        const byId = new Map(rows.map((row) => [row.id, row]));
        tracks = input.trackIds
          .map((id) => byId.get(id))
          .filter((row): row is typeof musicTracks.$inferSelect => Boolean(row));
      } else if (input.query.trim()) {
        const { searchMusicLibrary } = await import('@dockflow/client/lib/search-music-library');
        const { toDiscoveryTrack } = await import('./music-discovery');
        const library = await db.select().from(musicTracks).where(eq(musicTracks.userId, userId));
        const result = searchMusicLibrary(library.map(toDiscoveryTrack), [], input.query, {
          types: ['track'],
          limit: input.limit,
        });
        const ids = result.tracks.map((entry) => entry.track.id);
        const byId = new Map(library.map((row) => [row.id, row]));
        tracks = ids
          .map((id) => byId.get(id))
          .filter((row): row is typeof musicTracks.$inferSelect => Boolean(row));
      } else {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'trackIds or query required' });
      }
      if (!tracks.length) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'No matching library tracks' });
      }
      const items = tracks.map((track) => ({
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        artworkUrl: track.artworkUrl,
        url: track.residency === 'server' ? `/api/music/stream/${track.id}` : track.previewUrl,
        durationMs: track.durationMs,
      }));
      const existing = await queueRow(userId);
      const existingItems = existing ? (existing.items as typeof items) : [];
      let nextItems = items;
      let currentIndex = 0;
      if (input.mode === 'append' && existingItems.length) {
        nextItems = [...existingItems, ...items].slice(0, 1000);
        currentIndex = existing?.currentIndex ?? 0;
      } else if (input.mode === 'next' && existingItems.length) {
        const at = Math.min((existing?.currentIndex ?? -1) + 1, existingItems.length);
        nextItems = [...existingItems.slice(0, at), ...items, ...existingItems.slice(at)].slice(
          0,
          1000,
        );
        currentIndex = existing?.currentIndex ?? 0;
      }
      const values = {
        userId,
        items: nextItems,
        currentIndex,
        contextLabel: input.contextLabel,
        shuffle: existing?.shuffle ?? false,
        repeat: existing?.repeat ?? 'off',
        updatedAt: new Date(),
      };
      await db
        .insert(musicQueue)
        .values(values)
        .onConflictDoUpdate({ target: musicQueue.userId, set: values });
      emitMusicAutomationEvent(userId, 'queue.changed', {
        mode: input.mode,
        trackIds: tracks.map((track) => track.id),
        queueLength: nextItems.length,
      });
      const device = pickDevice(userId, input.deviceId);
      let deviceQueued: { deviceId: string; name: string; online: boolean } | null = null;
      if (device && input.mode === 'replace') {
        deviceQueued = queueMusicDeviceCommand(userId, device.deviceId, {
          type: 'transfer',
          transfer: {
            items: nextItems,
            currentIndex,
            contextLabel: input.contextLabel,
            shuffle: values.shuffle,
            repeat: values.repeat,
            positionSec: 0,
            playing: true,
            volume: device.state.volume ?? 1,
          },
        });
      } else if (device) {
        deviceQueued = queueMusicDeviceCommand(userId, device.deviceId, { type: 'play' });
      }
      return {
        queued: nextItems.length,
        tracks: tracks.map((track) => ({ id: track.id, title: track.title, artist: track.artist })),
        device: deviceQueued,
        persistedForNextClient: !deviceQueued,
      };
    }),

  /** Natural-language smart playlist: parse, preview, optionally create. */
  smartPlaylistFromText: protectedProcedure
    .input(
      z.object({
        text: z.string().min(1).max(500),
        name: z.string().min(1).max(200).optional(),
        create: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const parsed = parseSmartPlaylistRequest(input.text);
      const tracks = await enrichedLibraryTracks(ctx.session.user.id);
      const matched = evaluateSmartPlaylist(tracks, parsed.rules);
      let playlist: { id: number; name: string } | null = null;
      if (input.create) {
        const db = requireDb();
        const [row] = await db
          .insert(musicPlaylists)
          .values({
            userId: ctx.session.user.id,
            name: (input.name ?? parsed.name).slice(0, 200),
            trackIds: [],
            kind: 'smart',
            rules: parsed.rules,
          })
          .returning();
        playlist = row ? { id: row.id, name: row.name } : null;
        if (playlist) {
          emitMusicAutomationEvent(ctx.session.user.id, 'playlist.created', {
            playlistId: playlist.id,
            name: playlist.name,
            kind: 'smart',
            source: 'natural-language',
          });
        }
      }
      return {
        name: input.name ?? parsed.name,
        rules: parsed.rules,
        explanations: parsed.explanations,
        count: matched.length,
        trackIds: matched.map((track) => track.id),
        playlist,
      };
    }),

  automationHooks: protectedProcedure.query(async ({ ctx }) => {
    const state = await loadState(ctx.session.user.id);
    return state.hooks.map(publicHook);
  }),

  createAutomationHook: hostProcedure
    .input(
      z.object({
        name: z.string().min(1).max(100),
        url: z.string().min(1).max(2000),
        events: z.array(eventTypeInput).min(1).max(MUSIC_AUTOMATION_EVENTS.length),
        secret: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const validated = validateWebhookUrl(input.url);
      if (!validated.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: validated.error });
      const state = await loadState(ctx.session.user.id);
      if (state.hooks.length >= MAX_HOOKS) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: `At most ${MAX_HOOKS} hooks` });
      }
      const secret = input.secret?.trim() || randomBytes(24).toString('hex');
      const hook: AutomationHook = {
        id: randomUUID(),
        name: input.name.trim(),
        url: validated.url,
        events: [...new Set(input.events)],
        secret,
        createdAt: new Date().toISOString(),
      };
      state.hooks = [...state.hooks, hook];
      await saveState(ctx.session.user.id, state);
      // The secret is returned once, at creation, for signature checks.
      return { ...publicHook(hook), secret };
    }),

  deleteAutomationHook: hostProcedure
    .input(z.object({ id: z.string().max(64) }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadState(ctx.session.user.id);
      const before = state.hooks.length;
      state.hooks = state.hooks.filter((hook) => hook.id !== input.id);
      if (state.hooks.length === before) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Hook not found' });
      }
      await saveState(ctx.session.user.id, state);
      return { ok: true };
    }),

  testAutomationHook: hostProcedure
    .input(z.object({ id: z.string().max(64) }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadState(ctx.session.user.id);
      const hook = state.hooks.find((entry) => entry.id === input.id);
      if (!hook) throw new TRPCError({ code: 'NOT_FOUND', message: 'Hook not found' });
      const event = buildAutomationEvent(
        'automation.test',
        { hookId: hook.id, name: hook.name },
        randomUUID(),
      );
      state.events = [event, ...state.events].slice(0, MAX_EVENTS);
      await saveState(ctx.session.user.id, state);
      await deliver(ctx.session.user.id, hook, event, RETRY_DELAYS_MS.length);
      const after = await loadState(ctx.session.user.id);
      return after.deliveries.find((entry) => entry.eventId === event.id) ?? null;
    }),

  automationEvents: protectedProcedure.query(async ({ ctx }) => {
    const state = await loadState(ctx.session.user.id);
    return { events: state.events, deliveries: state.deliveries };
  }),
};

import { randomBytes } from 'node:crypto';
import { activeExtensions } from '@dockflow/client/lib/active-extensions';
import { buildMetadataRequest } from '@dockflow/client/lib/build-metadata-request';
import { extractMetadataCandidates } from '@dockflow/client/lib/extract-metadata-candidates';
import { isRemoteCode } from '@dockflow/client/lib/is-remote-code';
import { matchExtensions } from '@dockflow/client/lib/match-extensions';
import { normalizeExtensionState } from '@dockflow/client/lib/normalize-extension-state';
import { normalizeRemoteCommand } from '@dockflow/client/lib/normalize-remote-command';
import { remoteCodeFromBytes } from '@dockflow/client/lib/remote-code-from-bytes';
import { resolvePlaylistWithExtension } from '@dockflow/client/lib/resolve-playlist-with-extension';
import { validateExtensionManifest } from '@dockflow/client/lib/validate-extension-manifest';
import {
  BUILTIN_EXTENSIONS,
  CONTROL_STATUS,
  EXTENSION_KINDS,
  type RemoteCommand,
  VIDEO_CONTROL_ACTIONS,
} from '@dockflow/client/lib/video-extensions';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { fetchGuardedText } from './fetch-guarded-text';
import { hostProcedure, protectedProcedure } from './procedure';

/**
 * Video slice 21 (parity §25): declarative extension registry surface
 * (validate / resolve playlist parsers / metadata fetchers) and the
 * phone-remote pairing + command queue with its tokenised web UI.
 * Extensions never execute code: manifests are validated data, every
 * fetch goes through the stream SSRF guard, and remote commands are
 * transport-only. Contract: .agents/notes/requirements/video-extensions-control.md.
 */

const stateInput = z
  .object({
    userExtensions: z.array(z.unknown()).max(64).default([]),
    disabledBuiltinIds: z.array(z.string().max(64)).max(64).default([]),
  })
  .prefault({});

interface RemotePairing {
  code: string;
  token: string;
  userId: string;
  expiresAt: number;
  queue: Array<{ seq: number; command: RemoteCommand; at: number }>;
  nextSeq: number;
  lastCommandAt: number | null;
}

const pairingsByCode = new Map<string, RemotePairing>();
const codeByUser = new Map<string, string>();

function livePairing(code: string): RemotePairing | null {
  const pairing = pairingsByCode.get(code);
  if (!pairing) return null;
  if (pairing.expiresAt < Date.now()) {
    pairingsByCode.delete(code);
    if (codeByUser.get(pairing.userId) === code) codeByUser.delete(pairing.userId);
    return null;
  }
  return pairing;
}

function mintPairing(userId: string): RemotePairing {
  const prior = codeByUser.get(userId);
  if (prior) pairingsByCode.delete(prior);
  let code = remoteCodeFromBytes(randomBytes(8));
  while (pairingsByCode.has(code)) code = remoteCodeFromBytes(randomBytes(8));
  const pairing: RemotePairing = {
    code,
    token: randomBytes(24).toString('base64url'),
    userId,
    expiresAt: Date.now() + 12 * 3600_000,
    queue: [],
    nextSeq: 1,
    lastCommandAt: null,
  };
  pairingsByCode.set(code, pairing);
  codeByUser.set(userId, code);
  return pairing;
}

function enqueue(pairing: RemotePairing, command: RemoteCommand): number {
  if (pairing.queue.length >= 64)
    throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'Remote queue is full' });
  const seq = pairing.nextSeq++;
  pairing.queue.push({ seq, command, at: Date.now() });
  pairing.lastCommandAt = Date.now();
  return seq;
}

function pairingForUser(userId: string): RemotePairing | null {
  const code = codeByUser.get(userId);
  return code ? livePairing(code) : null;
}

export const videoExtensionProcedures = {
  extensionCatalogue: protectedProcedure.query(() => ({
    kinds: EXTENSION_KINDS,
    builtins: BUILTIN_EXTENSIONS,
    controlActions: VIDEO_CONTROL_ACTIONS,
    status: CONTROL_STATUS,
  })),

  extensionValidate: protectedProcedure
    .input(z.object({ manifest: z.unknown() }))
    .mutation(({ input }) => validateExtensionManifest(input.manifest)),

  /** Match a URL against built-in + user extensions; a matched
   * playlist parser fetches (guarded) and parses the body. */
  extensionResolve: hostProcedure
    .input(z.object({ url: z.string().min(1).max(4096), state: stateInput }))
    .mutation(async ({ input }) => {
      const extensions = activeExtensions(normalizeExtensionState(input.state));
      const matched = matchExtensions(extensions, input.url);
      const parser = matched.find((ext) => ext.kind === 'playlist-parser');
      let items: Array<{ title: string; url: string }> = [];
      let note: string | null = null;
      if (parser) {
        const fetched = await fetchGuardedText(input.url, {}, 2 * 1024 * 1024);
        items = resolvePlaylistWithExtension(parser, fetched.text, fetched.finalUrl);
        note =
          items.length > 0
            ? `${parser.name} resolved ${items.length} item(s)`
            : `${parser.name} matched but found no playable items`;
      } else if (matched.length === 0) {
        note = 'No enabled extension claims this URL';
      }
      return {
        matched: matched.map((ext) => ({ id: ext.id, name: ext.name, kind: ext.kind })),
        parserId: parser?.id ?? null,
        items,
        note,
      };
    }),

  /** Run one metadata-fetcher extension for a title. */
  extensionMetadata: hostProcedure
    .input(
      z.object({
        manifest: z.unknown(),
        title: z.string().min(1).max(300),
        year: z.number().int().min(1800).max(2200).nullable().default(null),
      }),
    )
    .mutation(async ({ input }) => {
      const checked = validateExtensionManifest(input.manifest);
      if (!checked.ok || !checked.extension || checked.extension.kind !== 'metadata-fetcher')
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: checked.errors.join('; ') || 'Not a metadata-fetcher extension',
        });
      const requestUrl = buildMetadataRequest(checked.extension, {
        title: input.title,
        year: input.year,
      });
      if (!requestUrl)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Extension has no endpoint' });
      const fetched = await fetchGuardedText(requestUrl, {}, 1024 * 1024);
      return {
        provider: checked.extension.name,
        provides: checked.extension.metadata?.provides ?? 'both',
        ...extractMetadataCandidates(fetched.text, fetched.finalUrl),
      };
    }),

  remoteCreate: protectedProcedure.mutation(({ ctx }) => {
    const pairing = mintPairing(ctx.session.user.id);
    return {
      code: pairing.code,
      token: pairing.token,
      expiresAt: pairing.expiresAt,
      path: `/api/video/remote/${pairing.code}?token=${pairing.token}`,
    };
  }),

  remoteStatus: protectedProcedure.query(({ ctx }) => {
    const pairing = pairingForUser(ctx.session.user.id);
    return pairing
      ? {
          paired: true,
          code: pairing.code,
          expiresAt: pairing.expiresAt,
          queued: pairing.queue.length,
          lastCommandAt: pairing.lastCommandAt,
        }
      : { paired: false, code: null, expiresAt: null, queued: 0, lastCommandAt: null };
  }),

  remoteRevoke: protectedProcedure.mutation(({ ctx }) => {
    const pairing = pairingForUser(ctx.session.user.id);
    if (pairing) {
      pairingsByCode.delete(pairing.code);
      codeByUser.delete(ctx.session.user.id);
    }
    return { revoked: Boolean(pairing) };
  }),

  /** Panel side: drain queued remote commands (ack by draining). */
  remotePoll: protectedProcedure.mutation(({ ctx }) => {
    const pairing = pairingForUser(ctx.session.user.id);
    if (!pairing) return { commands: [] as Array<{ seq: number; command: RemoteCommand }> };
    const commands = pairing.queue.map(({ seq, command }) => ({ seq, command }));
    pairing.queue = [];
    return { commands };
  }),

  /** Phone side via tRPC (the web UI posts to the HTTP surface). */
  remoteCommand: protectedProcedure
    .input(
      z.object({
        code: z.string().max(16),
        token: z.string().max(128),
        command: z.unknown(),
      }),
    )
    .mutation(({ input }) => {
      const pairing = isRemoteCode(input.code) ? livePairing(input.code) : null;
      if (!pairing || pairing.token !== input.token)
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Unknown or expired remote pairing' });
      const command = normalizeRemoteCommand(input.command);
      if (!command) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown command' });
      return { seq: enqueue(pairing, command) };
    }),
};

/** Remote-control page type sizes (px): standalone phone page, sized
 * for touch rather than the UI type scale. */
const REMOTE_PAGE_TITLE_FONT_SIZE_PX = 18;
const REMOTE_PAGE_BUTTON_FONT_SIZE_PX = 16;
const REMOTE_PAGE_STATUS_FONT_SIZE_PX = 14;

const REMOTE_PAGE = (code: string, token: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dockflow Video remote</title>
<style>body{font-family:system-ui;background:#111;color:#eee;margin:0;padding:24px}
h1{font-size:${REMOTE_PAGE_TITLE_FONT_SIZE_PX}px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;max-width:420px}
button{padding:18px 8px;font-size:${REMOTE_PAGE_BUTTON_FONT_SIZE_PX}px;border-radius:12px;border:1px solid #444;background:#222;color:#eee}
button:active{background:#333}#status{margin-top:16px;color:#aaa;font-size:${REMOTE_PAGE_STATUS_FONT_SIZE_PX}px}</style></head>
<body><h1>Dockflow Video remote · ${code}</h1>
<div class="grid">
<button data-cmd="previous">⏮ Prev</button><button data-cmd="toggle">⏯ Play/Pause</button><button data-cmd="next">Next ⏭</button>
<button data-cmd="seek-back">−10s</button><button data-cmd="stop">Stop</button><button data-cmd="seek-forward">+10s</button>
<button data-cmd="volume-down">Vol −</button><button data-cmd="mute">Mute</button><button data-cmd="volume-up">Vol +</button>
<button data-cmd="rate-down">Slower</button><button data-cmd="rate-up">Faster</button>
</div><p id="status">Paired. Commands go to the open Video panel.</p>
<script>
const token = ${JSON.stringify(token)};
let volume = 0.8, rate = 1;
document.querySelectorAll('button').forEach((button) => {
  button.addEventListener('click', async () => {
    let kind = button.dataset.cmd, value = null;
    if (kind === 'volume-up') { kind = 'volume'; value = Math.min(1, volume += 0.1); }
    if (kind === 'volume-down') { kind = 'volume'; value = Math.max(0, volume -= 0.1); }
    if (kind === 'rate-up') { kind = 'rate'; value = Math.min(4, rate *= 1.25); }
    if (kind === 'rate-down') { kind = 'rate'; value = Math.max(0.25, rate /= 1.25); }
    const response = await fetch(location.pathname + '/command?token=' + encodeURIComponent(token), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind, value }),
    });
    document.getElementById('status').textContent = response.ok
      ? 'Sent ' + button.textContent.trim()
      : 'Pairing expired — create a new code in Dockflow.';
  });
});
</script></body></html>`;

/** Tokenised phone-remote surface; token is the credential. */
export async function handleRemoteRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const match = /^\/api\/video\/remote\/([A-Z2-9]{8})(\/command)?$/.exec(url.pathname);
  if (!match) return null;
  const code = match[1] as string;
  const pairing = isRemoteCode(code) ? livePairing(code) : null;
  const token = url.searchParams.get('token') ?? '';
  if (!pairing || pairing.token !== token)
    return Response.json({ error: 'unknown or expired remote pairing' }, { status: 403 });
  if (!match[2]) {
    if (request.method !== 'GET') return new Response(null, { status: 405 });
    return new Response(REMOTE_PAGE(code, token), {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const body: unknown = await request.json().catch((error: unknown) => {
    ignoreCaughtError(
      'handle remote request in video extensions',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return null;
  });
  const command = normalizeRemoteCommand(body);
  if (!command) return Response.json({ error: 'unknown command' }, { status: 400 });
  try {
    return Response.json({ seq: enqueue(pairing, command) });
  } catch {
    return Response.json({ error: 'remote queue is full' }, { status: 429 });
  }
}

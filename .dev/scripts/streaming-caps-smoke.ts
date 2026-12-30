/**
 * Streaming caps / SSRF / redirect-credential smoke checks
 * (.agents/notes/requirements/streaming-caps.md). No network: fetch is stubbed.
 */

import { assertUpstreamUrlAllowed } from '../../packages/server/src/assert-upstream-url-allowed';
import { capRequestBody } from '../../packages/server/src/cap-request-body';
import { clampAcpOutputByteLimit } from '../../packages/server/src/clamp-acp-output-byte-limit';
import { clipboardItemInput } from '../../packages/server/src/clipboard-item-input';
import { decodeBase64WithCap } from '../../packages/server/src/decode-base64-with-cap';
import { fetchUpstream } from '../../packages/server/src/fetch-upstream';
import {
  PayloadTooLargeError,
  readBodyWithCap,
} from '../../packages/server/src/read-body-with-cap';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok' : 'FAIL'} - ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) failures += 1;
}
async function rejects(name: string, fn: () => Promise<unknown>) {
  try {
    await fn();
    check(name, false, 'did not throw');
  } catch {
    check(name, true);
  }
}

// --- readBodyWithCap cancels early -------------------------------------------
{
  let pulled = 0;
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulled += 1;
      controller.enqueue(new Uint8Array(1024).fill(65));
      if (pulled > 1000) controller.close();
    },
    cancel() {
      cancelled = true;
    },
  });
  await rejects('stream cap throws', () => readBodyWithCap(stream, 4096));
  check('stream cap cancels producer', cancelled);
  check('stream cap stops pulling early', pulled < 20, `${pulled} chunks pulled`);
  const ok = await readBodyWithCap(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('hello'));
        controller.close();
      },
    }),
    4096,
  );
  check('under-cap body reads fully', Buffer.from(ok).toString() === 'hello');
}

// --- redirect credential policy ----------------------------------------------
const realFetch = globalThis.fetch;
interface Seen {
  url: string;
  authorization: string | null;
  cookie: string | null;
}
async function redirectScenario(
  hops: { status: number; location?: string }[],
  startUrl: string,
  headers: [string, string][],
): Promise<Seen[]> {
  const seen: Seen[] = [];
  let call = 0;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const h = new Headers(init?.headers);
    seen.push({
      url: String(input),
      authorization: h.get('authorization'),
      cookie: h.get('cookie'),
    });
    const hop = hops[Math.min(call, hops.length - 1)] as { status: number; location?: string };
    call += 1;
    return new Response(hop.location ? null : 'done', {
      status: hop.status,
      headers: hop.location ? { location: hop.location } : {},
    });
  }) as unknown as typeof fetch;
  try {
    await fetchUpstream(startUrl, { headers, maxBytes: 1024 });
  } finally {
    globalThis.fetch = realFetch;
  }
  return seen;
}
{
  const auth: [string, string][] = [
    ['authorization', 'Bearer secret'],
    ['cookie', 'session=abc'],
  ];
  const cross = await redirectScenario(
    [{ status: 302, location: 'https://8.8.4.4/landing' }, { status: 200 }],
    'https://8.8.8.8/start',
    auth,
  );
  check('cross-origin redirect strips Authorization', cross[1]?.authorization === null);
  check('cross-origin redirect strips Cookie', cross[1]?.cookie === null);
  check('first hop keeps credentials', cross[0]?.authorization === 'Bearer secret');

  const same = await redirectScenario(
    [{ status: 302, location: '/next' }, { status: 200 }],
    'https://8.8.8.8/start',
    auth,
  );
  check('same-origin redirect keeps Authorization', same[1]?.authorization === 'Bearer secret');
  check('same-origin redirect keeps Cookie', same[1]?.cookie === 'session=abc');

  const downgrade = await redirectScenario(
    [{ status: 302, location: 'http://8.8.8.8/next' }, { status: 200 }],
    'https://8.8.8.8/start',
    auth,
  );
  check('https->http downgrade strips Authorization', downgrade[1]?.authorization === null);

  const embedded = await redirectScenario(
    [{ status: 302, location: 'https://8.8.4.4/landing' }, { status: 200 }],
    'https://user:pass@8.8.8.8/start',
    [],
  );
  check(
    'embedded userinfo becomes Basic auth on first hop',
    embedded[0]?.authorization === `Basic ${Buffer.from('user:pass').toString('base64')}`,
  );
  check('embedded userinfo stripped cross-origin', embedded[1]?.authorization === null);
  check('userinfo removed from fetched URL', !embedded[0]?.url.includes('user:pass'));
}

// --- upstream body cap before materialising -----------------------------------
{
  let pulled = 0;
  globalThis.fetch = (async () =>
    new Response(
      new ReadableStream<Uint8Array>({
        pull(controller) {
          pulled += 1;
          controller.enqueue(new Uint8Array(64 * 1024));
          if (pulled > 1000) controller.close();
        },
      }),
      { status: 200 },
    )) as unknown as typeof fetch;
  try {
    await rejects('upstream over-cap body rejected', () =>
      fetchUpstream('https://8.8.8.8/big', { maxBytes: 128 * 1024 }),
    );
    check('upstream cap stops early', pulled < 10, `${pulled} chunks`);
  } finally {
    globalThis.fetch = realFetch;
  }
  globalThis.fetch = (async () =>
    new Response('x', {
      status: 200,
      headers: { 'content-length': String(100 * 1024 * 1024) },
    })) as unknown as typeof fetch;
  try {
    await rejects('declared content-length over cap refused', () =>
      fetchUpstream('https://8.8.8.8/big', { maxBytes: 1024 }),
    );
  } finally {
    globalThis.fetch = realFetch;
  }
}

// --- SSRF embedded-IPv4 forms --------------------------------------------------
{
  const blockedDefault = [
    'http://[::127.0.0.1]/', // IPv4-compatible loopback
    'http://[::ffff:7f00:1]/', // mapped loopback, hex form
    'http://[64:ff9b::a9fe:a9fe]/', // NAT64 metadata 169.254.169.254
    'http://[64:ff9b:1::a9fe:a9fe]/', // local-use NAT64 metadata
    'http://[2002:7f00:1::]/', // 6to4 loopback
    'http://[2002:a9fe:a9fe::]/', // 6to4 metadata
    'http://[2001:0:4136:e378:8000:63bf:3fff:fdd2]/', // Teredo client XOR-decodes to 192.0.2.45 (documentation)
    'http://[2001:0:a9fe:a9fe::]/', // Teredo server = metadata
    'http://metadata.google.internal./', // trailing dot
    'http://localhost./',
  ];
  for (const raw of blockedDefault) {
    await rejects(`SSRF blocked by default: ${raw}`, () => assertUpstreamUrlAllowed(new URL(raw)));
  }
  // Even with private+loopback opt-in, metadata embeddings stay blocked.
  for (const raw of [
    'http://[64:ff9b::a9fe:a9fe]/',
    'http://[2002:a9fe:a9fe::]/',
    'http://[::a9fe:a9fe]/',
  ]) {
    await rejects(`SSRF metadata blocked with opt-in: ${raw}`, () =>
      assertUpstreamUrlAllowed(new URL(raw), {
        allowPrivateNetwork: true,
        allowLoopback: true,
      }),
    );
  }
  // Loopback embeddings allowed only with explicit loopback opt-in.
  await assertUpstreamUrlAllowed(new URL('http://[::ffff:7f00:1]:5173/'), {
    allowPrivateNetwork: true,
    allowLoopback: true,
  });
  check('mapped loopback allowed with allowLoopback', true);
  await rejects('6to4 private blocked by default', () =>
    assertUpstreamUrlAllowed(new URL('http://[2002:c0a8:101::]/')),
  );
  await assertUpstreamUrlAllowed(new URL('http://[2002:c0a8:101::]/'), {
    allowPrivateNetwork: true,
  });
  check('6to4 private allowed with allowPrivateNetwork', true);
}

// --- request body cap -----------------------------------------------------------
{
  const big = new Request('http://localhost/api/trpc', {
    method: 'POST',
    body: 'x'.repeat(100_000),
    headers: { 'content-type': 'application/json' },
  });
  const capped = await capRequestBody(big, 1024);
  check('over-cap request body is 413', capped instanceof Response && capped.status === 413);
  const small = new Request('http://localhost/api/trpc', {
    method: 'POST',
    body: '{"ok":true}',
    headers: { 'content-type': 'application/json' },
  });
  const passed = await capRequestBody(small, 1024);
  check(
    'under-cap request passes through rebuilt',
    passed instanceof Request && (await passed.text()) === '{"ok":true}',
  );
}

// --- base64 cap before decode ---------------------------------------------------
{
  const encoded = Buffer.alloc(3000, 1).toString('base64');
  let threw = false;
  try {
    decodeBase64WithCap(encoded, 1024);
  } catch (error) {
    threw = error instanceof PayloadTooLargeError;
  }
  check('base64 over cap refused pre-decode', threw);
  check('base64 under cap decodes', decodeBase64WithCap(encoded, 4096).length === 3000);
}

// --- clipboard combined cap ------------------------------------------------------
{
  const base = { kind: 'text' as const, preview: '', pinned: false, hash: 'h' };
  check(
    'clipboard item under combined cap accepted',
    clipboardItemInput.safeParse({ ...base, text: 'x'.repeat(1000) }).success,
  );
  check(
    'clipboard item over combined cap refused',
    !clipboardItemInput.safeParse({
      ...base,
      text: 'x'.repeat(256 * 1024),
      html: 'y'.repeat(256 * 1024),
      imageDataUrl: 'z'.repeat(1_500_000),
    }).success,
  );
}

// --- ACP output limit clamp -------------------------------------------------------
check('ACP limit undefined -> 1 MB default', clampAcpOutputByteLimit(undefined) === 1024 * 1024);
check('ACP limit 0 clamped up', clampAcpOutputByteLimit(0) === 1024);
check('ACP limit huge clamped down', clampAcpOutputByteLimit(10 ** 12) === 4 * 1024 * 1024);
check('ACP limit NaN -> default', clampAcpOutputByteLimit(Number.NaN) === 1024 * 1024);
check('ACP limit in range kept', clampAcpOutputByteLimit(65_536) === 65_536);

console.log(failures === 0 ? 'streaming-caps-smoke: all ok' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);

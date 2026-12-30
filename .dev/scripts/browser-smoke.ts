/**
 * Browser panel smoke checks (no DB, no server restart):
 *  - scramjet/eruda assets exist and are servable via the asset route
 *  - client-asset SW/inject/transport files exist
 *  - wisp + fetch routes reject unauthenticated requests
 *  - ad/tracker blocklist matcher (incl. subdomains, no false positives)
 *  - omnibox normalisation + proxy codec round-trip
 *  - download filename/path safety
 *  - upstream SSRF guard rejects loopback/metadata
 *  - wisp protocol over a Bun websocket (auth shimmed): connection opens,
 *    loopback stream refused (wisp options are fixed strict — private/
 *    loopback unreachable even with allowLocalNetwork; see server/browser.ts)
 * Run: bun run .dev/scripts/browser-smoke.ts
 */
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {
  isBlockedHostname,
  isBlockedUrl,
} from '@dockflow/plugin-browser/functions/browser-blocklist';
import {
  browserCodecDecode,
  browserCodecEncode,
  normalizeOmniboxInput,
  proxiedUrl,
  unproxiedUrl,
} from '@dockflow/plugin-browser/functions/browser-url';
import {
  assertUpstreamAllowed,
  type BrowserSocketData,
  browserAssetPaths,
  browserWebSocketHandlers,
  filenameFromUrl,
  handleBrowserRequest,
  resolveDownloadPath,
  safeDownloadFilename,
} from '../../packages/server/src/browser';
import { isBlockedHostname, isBlockedUrl } from '../../plugins/browser/functions/browser-blocklist';
import {
  browserCodecDecode,
  browserCodecEncode,
  normalizeOmniboxInput,
  proxiedUrl,
  unproxiedUrl,
} from '../../plugins/browser/functions/browser-url';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

// Assets on disk + servable.
for (const asset of browserAssetPaths()) {
  check(`asset exists: ${asset.name}`, existsSync(asset.path), asset.path);
}
for (const file of [
  'packages/client/assets/scramjet/sw.js',
  'packages/client/assets/scramjet/inject.js',
  'packages/client/assets/scramjet/transport.js',
]) {
  check(`client asset exists: ${file}`, existsSync(path.join(process.cwd(), file)));
}
const assetResponse = await handleBrowserRequest(
  new Request('http://localhost/api/browser/assets/scramjet.wasm'),
  { session: null, upgrade: () => false },
);
check(
  'wasm asset servable without auth',
  assetResponse instanceof Response &&
    assetResponse.status === 200 &&
    assetResponse.headers.get('content-type') === 'application/wasm',
);

// Unauthenticated rejection.
for (const [name, request] of [
  ['wisp upgrade', new Request('http://localhost/api/browser/wisp/')],
  ['ws relay upgrade', new Request('http://localhost/api/browser/ws')],
  [
    'fetch transport',
    new Request('http://localhost/api/browser/fetch', {
      method: 'POST',
      body: JSON.stringify({ url: 'https://example.com/' }),
      headers: { 'content-type': 'application/json' },
    }),
  ],
] as const) {
  const response = await handleBrowserRequest(request, {
    session: null,
    upgrade: () => true,
  });
  check(`unauth rejected: ${name}`, response instanceof Response && response.status === 401);
}
const unrelated = await handleBrowserRequest(new Request('http://localhost/api/trpc/health'), {
  session: null,
  upgrade: () => false,
});
check('non-browser path returns null', unrelated === null);

// Blocklist matcher.
check('blocklist: exact domain', isBlockedHostname('doubleclick.net'));
check('blocklist: subdomain', isBlockedHostname('ads.doubleclick.net'));
check('blocklist: analytics subdomain', isBlockedHostname('www.google-analytics.com'));
check('blocklist: no false positive suffix', !isBlockedHostname('notdoubleclick.net'));
check('blocklist: no false positive parent', !isBlockedHostname('google.com'));
check('blocklist: url form', isBlockedUrl('https://connect.facebook.net/en_US/fbevents.js'));
check('blocklist: clean url', !isBlockedUrl('https://example.com/'));

// Omnibox + codec.
check('omnibox: bare domain', normalizeOmniboxInput('example.com') === 'https://example.com');
check(
  'omnibox: localhost http',
  normalizeOmniboxInput('localhost:5173/foo') === 'http://localhost:5173/foo',
);
check(
  'omnibox: search fallback',
  normalizeOmniboxInput('hello world') === 'https://duckduckgo.com/?q=hello%20world',
);
check(
  'omnibox: explicit scheme',
  normalizeOmniboxInput('https://example.com/a?b=c') === 'https://example.com/a?b=c',
);
const roundTrip = 'https://example.com/path?q=1&r=2#frag';
check('codec round-trip', browserCodecDecode(browserCodecEncode(roundTrip)) === roundTrip);
const proxied = proxiedUrl(roundTrip, 'private', 'http://localhost:5173');
const unproxied = unproxiedUrl(proxied);
check(
  'proxy url round-trip (private)',
  unproxied?.url === roundTrip && unproxied?.profile === 'private',
  proxied,
);

// Download path safety.
check('filename: traversal stripped', safeDownloadFilename('../../etc/passwd') === 'passwd');
check('filename: dotfile stripped', safeDownloadFilename('.env') === 'env');
check(
  'filename: from content-disposition',
  filenameFromUrl('https://example.com/x', 'attachment; filename="report final.pdf"') ===
    'report final.pdf',
);
check(
  'download path inside downloads/',
  resolveDownloadPath('../evil.sh').startsWith(path.join(process.cwd(), 'downloads') + path.sep),
);

// SSRF guard.
for (const target of [
  'http://127.0.0.1:3001/',
  'http://169.254.169.254/latest/meta-data/',
  'file:///etc/passwd',
]) {
  let rejected = false;
  try {
    await assertUpstreamAllowed(new URL(target));
  } catch {
    rejected = true;
  }
  check(`ssrf guard rejects ${target}`, rejected);
}

// Wisp through the Bun websocket handlers (session shimmed by constructing
// socket data directly, as handleBrowserRequest would). The wisp endpoint
// must refuse loopback streams: wisp-js options are process-global and fixed
// strict (allow_private_ips/allow_loopback_ips false), so per-request local
// access lives only in the fetch/WS transport, never in wisp.
let echoConnections = 0;
const echo = net.createServer((socket) => {
  echoConnections += 1;
  socket.pipe(socket);
});
await new Promise<void>((resolve) => echo.listen(0, '127.0.0.1', resolve));
const echoPort = (echo.address() as net.AddressInfo).port;
const server = Bun.serve<BrowserSocketData>({
  hostname: '127.0.0.1',
  port: 0,
  fetch(request, bunServer) {
    const upgraded = bunServer.upgrade(request, {
      data: { kind: 'browser-wisp', userId: 'smoke', adBlock: true, allowLocalNetwork: true },
    });
    return upgraded ? undefined : new Response('upgrade failed', { status: 400 });
  },
  websocket: browserWebSocketHandlers,
});
try {
  // wisp-js client is untyped.
  // @ts-expect-error untyped package
  const { client: wispClient } = await import('@mercuryworkshop/wisp-js/client');
  const connection = new wispClient.ClientConnection(`ws://127.0.0.1:${server.port}/wisp/`);
  await new Promise<void>((resolve, reject) => {
    connection.onopen = resolve;
    connection.onerror = reject;
    setTimeout(() => reject(new Error('wisp open timeout')), 5000);
  });
  check('wisp: connection opens', true);
  const stream = connection.create_stream('127.0.0.1', echoPort);
  const refusal = await new Promise<{ closed: boolean; echoed: boolean }>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('wisp loopback refusal timeout')), 5000);
    stream.onmessage = () => {
      clearTimeout(timer);
      resolve({ closed: false, echoed: true });
    };
    stream.onclose = () => {
      clearTimeout(timer);
      resolve({ closed: true, echoed: false });
    };
    stream.send(new TextEncoder().encode('hello-dockflow-wisp'));
  });
  check(
    'wisp: loopback stream refused, echo server untouched',
    refusal.closed && !refusal.echoed && echoConnections === 0,
    `closed=${refusal.closed} echoed=${refusal.echoed} echoConnections=${echoConnections}`,
  );
  connection.close();
} catch (error) {
  check('wisp end-to-end', false, error instanceof Error ? error.message : String(error));
} finally {
  server.stop(true);
  echo.close();
}

console.log(
  failures === 0 ? '\nAll browser smoke checks passed.' : `\n${failures} check(s) FAILED.`,
);
process.exit(failures === 0 ? 0 : 1);

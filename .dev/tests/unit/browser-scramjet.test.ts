import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { browserFrameName } from '../../../packages/client/src/lib/browser-engine/browser-frame-name';
import { ASSET_FILES } from '../../../packages/server/src/browser/browser-assets';
import { fetchErrorStatus } from '../../../packages/server/src/browser/fetch-error-status';
import { frameFetchResult } from '../../../packages/server/src/browser/frame-fetch-result';
import { handleBrowserRequest } from '../../../packages/server/src/browser/handle-browser-request';
import { upstreamFetch } from '../../../packages/server/src/browser/upstream-fetch';
import { PayloadTooLargeError } from '../../../packages/server/src/read-body-with-cap';
import rsbuildConfig from '../../../rsbuild.config';

const root = process.cwd();
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('scramjet frame wiring', () => {
  test('frame name is non-empty, unique per tab, and sanitised', () => {
    // Scramjet core errors ("YOU NEED TO USE new ScramjetFrame()") and
    // returns null top/parent frame names when frameElement.name is
    // empty; _top/_parent rewriting depends on this name.
    expect(browserFrameName('main')).toBe('dockflow-browser-main');
    expect(browserFrameName('a')).not.toBe(browserFrameName('b'));
    expect(browserFrameName('')).toBe('dockflow-browser-main');
    expect(browserFrameName('x y/z')).toBe('dockflow-browser-x-y-z');
  });

  test('panel iframe is named', () => {
    const source = read('packages/client/src/components/browser/BrowserFrameContent.tsx');
    expect(source).toContain('name={browserFrameName(tabId)}');
  });
});

describe('scramjet asset serving', () => {
  test('build copies client-package assets to the served root', () => {
    // Source lives with the client package; the SW still serves from
    // /scramjet/sw.js because Rsbuild copies the assets dir verbatim
    // to the dist root (and serves it in dev).
    expect(rsbuildConfig.server?.publicDir).toEqual({
      name: 'packages/client/assets',
      copyOnBuild: true,
      watch: true,
    });
    for (const file of ['sw.js', 'inject.js', 'transport.js']) {
      expect(existsSync(path.join(root, 'packages/client/assets/scramjet', file))).toBe(true);
    }
  });

  test('served scramjet.js is the bundled build with embedded wasm', () => {
    // The plain build needs a manual setWasm() in every context; the
    // proxied page never got one ("rewriter wasm not found"). The
    // bundled build embeds the wasm (base64 AGFzbQ… = \0asm) and
    // calls setWasm synchronously at load.
    expect(ASSET_FILES['scramjet.js']!.file).toEndWith('dist/scramjet_bundled.js');
    const assetPath = path.join(root, ASSET_FILES['scramjet.js']!.file);
    if (existsSync(assetPath)) {
      expect(readFileSync(assetPath, 'utf8')).toContain('AGFzbQ');
    }
  });

  test('asset route serves scramjet.js without auth', async () => {
    const response = await handleBrowserRequest(
      new Request('http://localhost/api/browser/assets/scramjet.js?v=bundled-1'),
      { session: null, upgrade: () => false },
    );
    expect(response).toBeInstanceOf(Response);
    if (existsSync(path.join(root, ASSET_FILES['scramjet.js']!.file))) {
      expect(response?.status).toBe(200);
      expect(response?.headers.get('content-type')).toContain('text/javascript');
    }
  });

  test('SW and inject reference the versioned bundled asset', () => {
    const sw = read('packages/client/assets/scramjet/sw.js');
    const inject = read('packages/client/assets/scramjet/inject.js');
    expect(sw).toContain('/api/browser/assets/scramjet.js?v=bundled-1');
    expect(inject).toContain('/api/browser/assets/scramjet.js?v=bundled-1');
  });

  test('SW only rebuilds profile handlers when config actually changes', () => {
    // Keepalive re-sends config every 15s; rebuilding each time wipes
    // trackedClients/history mid-load.
    const sw = read('packages/client/assets/scramjet/sw.js');
    expect(sw).toContain('JSON.stringify(nextConfig) !== JSON.stringify(config)');
  });

  test('SW subresource errors are plain text, not an HTML page', () => {
    const sw = read('packages/client/assets/scramjet/sw.js');
    expect(sw).toContain("event.request.destination !== 'document'");
    expect(sw).toContain('Dockflow browser proxy error:');
  });
});

describe('browser upstream fetch', () => {
  test('hop-by-hop and framing response headers are not replayed', async () => {
    const server = Bun.serve({
      port: 0,
      fetch: () =>
        new Response('hello', {
          headers: { 'content-type': 'text/plain', connection: 'keep-alive' },
        }),
    });
    try {
      const result = await upstreamFetch(`http://127.0.0.1:${server.port}/x.js`, {
        allowLocalNetwork: true,
        headers: [['accept-encoding', 'gzip, deflate, br, zstd']],
      });
      const names = result.headers.map(([name]) => name);
      expect(result.status).toBe(200);
      expect(new TextDecoder().decode(result.body)).toBe('hello');
      expect(names).not.toContain('transfer-encoding');
      expect(names).not.toContain('connection');
      expect(names).not.toContain('content-length');
      expect(names).not.toContain('content-encoding');
    } finally {
      server.stop(true);
    }
  });
});

describe('browser fetch transport framing', () => {
  test('metadata frames into the body, however large the header set', () => {
    // YouTube-scale headers: ~12 KB JSON, ~16 KB base64 — as a
    // response header that overflowed Node's 16 KB header limit in
    // the dev proxy and failed the fetch as 500/502.
    const headers: [string, string][] = [
      ['content-security-policy', 'x'.repeat(14000)],
      ...Array.from({ length: 7 }, (_, i): [string, string] => [
        'set-cookie',
        `cookie-${i}=${'y'.repeat(400)}; Path=/; Secure`,
      ]),
    ];
    const body = new TextEncoder().encode('<html>youtube</html>');
    const framed = frameFetchResult({
      status: 200,
      statusText: 'OK',
      headers,
      body: body.buffer as ArrayBuffer,
      finalUrl: 'https://www.youtube.com/',
    });
    const metadataLength = new DataView(framed.buffer).getUint32(0, false);
    expect(metadataLength).toBeGreaterThan(16_384);
    const metadata = JSON.parse(
      new TextDecoder().decode(framed.subarray(4, 4 + metadataLength)),
    ) as { status: number; headers: [string, string][]; finalUrl: string };
    expect(metadata.status).toBe(200);
    expect(metadata.headers).toEqual(headers);
    expect(metadata.finalUrl).toBe('https://www.youtube.com/');
    expect(new TextDecoder().decode(framed.subarray(4 + metadataLength))).toBe(
      '<html>youtube</html>',
    );
  });

  test('empty body frames cleanly', () => {
    const framed = frameFetchResult({
      status: 204,
      statusText: 'No Content',
      headers: [],
      body: new ArrayBuffer(0),
      finalUrl: 'https://example.com/',
    });
    const metadataLength = new DataView(framed.buffer).getUint32(0, false);
    expect(framed.length).toBe(4 + metadataLength);
  });

  test('server sends no metadata headers; transport parses the frame', () => {
    const handler = read('packages/server/src/browser/handle-browser-request.ts');
    expect(handler).not.toContain('x-dockflow-headers');
    expect(handler).toContain("'x-dockflow-frame': '1'");
    const transport = read('packages/client/assets/scramjet/transport.js');
    expect(transport).toContain("response.headers.get('x-dockflow-frame') === '1'");
    expect(transport).toContain('getUint32(0, false)');
  });

  test('transport asset version stays in sync between SW and inject', () => {
    const sw = read('packages/client/assets/scramjet/sw.js');
    const inject = read('packages/client/assets/scramjet/inject.js');
    const version = sw.match(/transport\.js\?v=(\d+)/)?.[1];
    expect(version).toBeDefined();
    expect(inject).toContain(`transport.js?v=${version}`);
    expect(inject).not.toContain('transport.js?v=2');
  });

  test('fetch failures map to graceful statuses, never 500', () => {
    expect(fetchErrorStatus(new Error('reset'), false)).toBe(502);
    expect(fetchErrorStatus(new Error('reset'), true)).toBe(499);
    const abort = new Error('aborted');
    abort.name = 'AbortError';
    expect(fetchErrorStatus(abort, false)).toBe(499);
    const timeout = new Error('timed out');
    timeout.name = 'TimeoutError';
    expect(fetchErrorStatus(timeout, false)).toBe(504);
    expect(fetchErrorStatus(new PayloadTooLargeError(1024), false)).toBe(413);
  });
});

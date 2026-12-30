import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { browserFrameName } from '@dockflow/plugin-browser/functions/browser-engine/browser-frame-name';
import { ASSET_FILES } from '../../../packages/server/src/browser/browser-assets';
import { fetchErrorStatus } from '../../../packages/server/src/browser/fetch-error-status';
import { frameFetchResult } from '../../../packages/server/src/browser/frame-fetch-result';
import { handleBrowserRequest } from '../../../packages/server/src/browser/handle-browser-request';
import { upstreamFetch } from '../../../packages/server/src/browser/upstream-fetch';
import { PayloadTooLargeError } from '../../../packages/server/src/read-body-with-cap';
import { browserFrameName } from '../../../plugins/browser/functions/browser-engine/browser-frame-name';
import rsbuildConfig from '../../../rsbuild.config';
import { tsStructure } from '../../scripts/ts-structure';

const root = process.cwd();
const structure = (file: string) => tsStructure(readFileSync(path.join(root, file), 'utf8'));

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
    const frame = structure('plugins/browser/components/browser/BrowserFrameContent.tsx');
    const iframes = frame.jsxUsages.filter((usage) => usage.startsWith('iframe '));
    expect(iframes).toHaveLength(1);
    expect(iframes[0]).toContain('name={browserFrameName(tabId)}');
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
      // Decode the embedded base64 runs: one must start with the
      // wasm magic bytes (\0asm), proving the rewriter is embedded.
      const text = readFileSync(assetPath, 'utf8');
      const magics = [...text.matchAll(/[A-Za-z0-9+/=]{64,}/g)].map((match) =>
        Buffer.from(match[0].slice(0, 64), 'base64').subarray(0, 4).toString('latin1'),
      );
      expect(magics).toContain('\0asm');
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
    for (const file of [
      'packages/client/assets/scramjet/sw.js',
      'packages/client/assets/scramjet/inject.js',
    ]) {
      expect(structure(file).stringLiterals).toContain(
        '/api/browser/assets/scramjet.js?v=bundled-1',
      );
    }
  });

  test('SW only rebuilds profile handlers when config actually changes', () => {
    // Keepalive re-sends config every 15s; rebuilding each time wipes
    // trackedClients/history mid-load.
    const sw = structure('packages/client/assets/scramjet/sw.js');
    expect(sw.comparisons).toContain('JSON.stringify(nextConfig) !== JSON.stringify(config)');
  });

  test('SW subresource errors are plain text, not an HTML page', () => {
    const sw = structure('packages/client/assets/scramjet/sw.js');
    expect(sw.comparisons).toContain("event.request.destination !== 'document'");
    expect(sw.templates).toContain('Dockflow browser proxy error: $' + '{}');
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
      expect(
        names.filter((n) =>
          ['transfer-encoding', 'connection', 'content-length', 'content-encoding'].includes(n),
        ),
      ).toEqual([]);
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
    const handler = structure('packages/server/src/browser/handle-browser-request.ts');
    expect(handler.stringProperties['x-dockflow-frame']).toEqual(['1']);
    const transport = structure('packages/client/assets/scramjet/transport.js');
    expect(transport.comparisons).toContain("response.headers.get('x-dockflow-frame') === '1'");
    expect(transport.callArgs).toContain('view.getUint32(0, false)');
  });

  test('transport asset version stays in sync between SW and inject', () => {
    const versioned = (file: string) =>
      structure(file).stringLiterals.filter((literal) =>
        /^\/scramjet\/transport\.js\?v=\d+$/.test(literal),
      );
    const sw = versioned('packages/client/assets/scramjet/sw.js');
    const inject = versioned('packages/client/assets/scramjet/inject.js');
    expect(sw).toHaveLength(1);
    expect(inject).toEqual(sw);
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

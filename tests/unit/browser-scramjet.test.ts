import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { browserFrameName } from '../../src/lib/browser-engine/browser-frame-name';
import { ASSET_FILES } from '../../src/server/browser/browser-assets';
import { handleBrowserRequest } from '../../src/server/browser/handle-browser-request';
import { upstreamFetch } from '../../src/server/browser/upstream-fetch';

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

  test('panel iframe is named and carries no escapable sandbox', () => {
    const source = read('src/components/browser/BrowserFrameContent.tsx');
    expect(source).toContain('name={browserFrameName(tabId)}');
    // allow-scripts + allow-same-origin together is an escapable
    // no-op (Chrome sandbox-escape warning); proxied pages are
    // same-origin by design for the SW scope + panel bridge.
    expect(source).not.toContain('sandbox="');
  });
});

describe('scramjet asset serving', () => {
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

  test('SW and inject reference the versioned bundled asset, no wasm fetch', () => {
    const sw = read('public/scramjet/sw.js');
    const inject = read('public/scramjet/inject.js');
    expect(sw).toContain('/api/browser/assets/scramjet.js?v=bundled-1');
    expect(inject).toContain('/api/browser/assets/scramjet.js?v=bundled-1');
    // Bundled build self-initialises the wasm; a separate fetch is a
    // failure point and raced page-side rewriting.
    expect(sw).not.toContain('scramjet.wasm');
    expect(sw).not.toContain('ensureWasm');
  });

  test('SW only rebuilds profile handlers when config actually changes', () => {
    // Keepalive re-sends config every 15s; rebuilding each time wipes
    // trackedClients/history mid-load.
    const sw = read('public/scramjet/sw.js');
    expect(sw).toContain('JSON.stringify(nextConfig) !== JSON.stringify(config)');
  });

  test('SW subresource errors are plain text, not an HTML page', () => {
    const sw = read('public/scramjet/sw.js');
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

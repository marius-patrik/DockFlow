import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dir, '..', '..', '..');
const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8');
const config = JSON.parse(read('apps/native/tauri.conf.json'));

describe('tauri desktop config (row 31)', () => {
  test('identity, window and build wiring are coherent', () => {
    expect(config.productName).toBe('Dockflow');
    // Reverse-DNS identifier; changing it is a distribution decision
    // (breaks existing installs), so this only pins the shape.
    expect(config.identifier).toMatch(/^[a-z0-9]+(\.[a-z0-9-]+)+$/);
    expect(config.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(config.build.frontendDist).toBe('../../dist');
    expect(config.build.beforeBuildCommand).toContain('build');
    // Dev URL stays loopback: the desktop shell never points at a
    // hardcoded remote origin by default (anyone programme, row 21).
    expect(new URL(config.build.devUrl).hostname).toBe('127.0.0.1');
    const [window] = config.app.windows;
    expect(window.title).toBe('Dockflow');
    expect(window.minWidth).toBeLessThanOrEqual(window.width);
    expect(window.minHeight).toBeLessThanOrEqual(window.height);
  });

  test('every bundled icon exists on disk', () => {
    expect(config.bundle.active).toBe(true);
    for (const icon of config.bundle.icon) {
      expect(existsSync(path.join(ROOT, 'apps/native', icon))).toBe(true);
    }
  });

  test('capabilities stay minimal: core defaults + signed updater + window resize-drag only', () => {
    const capability = JSON.parse(read('apps/native/capabilities/default.json'));
    // Window permissions are exactly the set WindowEdgeResizeHandles
    // calls (startResizeDragging/setPosition/currentMonitor/
    // outerPosition/outerSize); no duplicates, nothing else.
    expect(capability.permissions).toEqual([
      'core:default',
      'updater:default',
      'core:window:allow-start-resize-dragging',
      'core:window:allow-set-position',
      'core:window:allow-current-monitor',
      'core:window:allow-outer-position',
      'core:window:allow-outer-size',
    ]);
  });

  test('CSP is set and fail-closed (row 111)', () => {
    const csp: string = config.app.security.csp;
    expect(typeof csp).toBe('string');
    const directives = new Map(
      csp.split(';').map((part) => {
        const [name, ...values] = part.trim().split(/\s+/);
        return [name, values] as const;
      }),
    );
    // Tauri IPC + asset protocol stay reachable; everything else
    // defaults to the bundled frontend only.
    expect(directives.get('default-src')).toContain("'self'");
    expect(directives.get('default-src')).toContain('ipc:');
    expect(directives.get('object-src')).toEqual(["'none'"]);
    expect(directives.get('base-uri')).toEqual(["'self'"]);
    // Exact script/connect allowances: wasm-unsafe-eval is the scoped
    // Monaco/WASM allowance; pairing is loopback http/ws + https/wss.
    expect(directives.get('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'", 'blob:']);
    // Paired local server media/artwork re-points to loopback http.
    expect(directives.get('img-src')).toContain('http://127.0.0.1:*');
    expect(directives.get('media-src')).toContain('http://127.0.0.1:*');
    expect(directives.get('connect-src')).toEqual([
      "'self'",
      'ipc:',
      'http://ipc.localhost',
      'http://127.0.0.1:*',
      'http://localhost:*',
      'ws://127.0.0.1:*',
      'ws://localhost:*',
      'https:',
      'wss:',
    ]);
  });
});

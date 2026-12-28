import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dir, '..', '..');
const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8');
const config = JSON.parse(read('apps/native/tauri.conf.json'));

describe('tauri desktop config (row 111)', () => {
  test('identity, window and build wiring are coherent', () => {
    expect(config.productName).toBe('Dockflow');
    // Reverse-DNS identifier; changing it is a distribution decision
    // (breaks existing installs), so this only pins the shape.
    expect(config.identifier).toMatch(/^[a-z0-9]+(\.[a-z0-9-]+)+$/);
    expect(config.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(config.build.frontendDist).toBe('../../dist');
    expect(config.build.beforeBuildCommand).toContain('build');
    // Dev URL stays loopback: the desktop shell never points at a
    // hardcoded remote origin by default (anyone programme, row 102).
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

  test('capabilities stay minimal: core defaults + signed updater only', () => {
    const capability = JSON.parse(read('apps/native/capabilities/default.json'));
    expect(capability.permissions).toEqual(['core:default', 'updater:default']);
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
    // No blanket script execution: no unsafe-eval / unsafe-inline
    // scripts (wasm-unsafe-eval is the scoped Monaco/WASM allowance).
    expect(directives.get('script-src')).not.toContain("'unsafe-eval'");
    expect(directives.get('script-src')).not.toContain("'unsafe-inline'");
    expect(directives.get('script-src')).not.toContain('*');
    // Server pairing is loopback/https only, never plain remote http.
    expect(directives.get('connect-src')).not.toContain('http:');
    expect(directives.get('connect-src')).toContain('https:');
  });

  test('no scaffold commands are exposed to the frontend', () => {
    const lib = read('apps/native/src/lib.rs');
    expect(lib).not.toContain('greet');
  });
});

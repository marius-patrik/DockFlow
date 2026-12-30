import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { type ClosableSocket, closeSocketQuietly } from '@dockflow/lib/close-socket-quietly';
import { watchReconnectDelay } from '@/lib/watch-reconnect-delay';
import { tsStructure } from '../../scripts/ts-structure';

const root = path.resolve(import.meta.dir, '../../..');
const structure = (file: string) => tsStructure(readFileSync(path.join(root, file), 'utf8'));

function fakeSocket(readyState: number) {
  const socket: ClosableSocket & { closes: number } = {
    readyState,
    onopen: () => {},
    onmessage: () => {},
    onclose: () => {},
    onerror: () => {},
    closes: 0,
    close() {
      this.closes += 1;
    },
  };
  return socket;
}

describe('watch reconnect backoff', () => {
  test('doubles per failed attempt and caps at 30s (502/flap safe)', () => {
    expect(watchReconnectDelay(1)).toBe(2_000);
    expect(watchReconnectDelay(2)).toBe(4_000);
    expect(watchReconnectDelay(3)).toBe(8_000);
    expect(watchReconnectDelay(4)).toBe(16_000);
    expect(watchReconnectDelay(5)).toBe(30_000);
    expect(watchReconnectDelay(50)).toBe(30_000);
  });

  test('monotonic non-decreasing, junk clamps to first step', () => {
    let previous = 0;
    for (let attempts = 1; attempts <= 20; attempts++) {
      const delay = watchReconnectDelay(attempts);
      expect(delay).toBeGreaterThanOrEqual(previous);
      previous = delay;
    }
    expect(watchReconnectDelay(0)).toBe(2_000);
    expect(watchReconnectDelay(-3)).toBe(2_000);
    expect(watchReconnectDelay(Number.NaN)).toBe(2_000);
    expect(watchReconnectDelay(Number.POSITIVE_INFINITY)).toBe(2_000);
  });
});

describe('closeSocketQuietly', () => {
  test('CONNECTING socket is not closed immediately (no console spam)', () => {
    const socket = fakeSocket(0);
    closeSocketQuietly(socket);
    expect(socket.closes).toBe(0);
    expect(socket.onmessage).toBeNull();
    expect(socket.onclose).toBeNull();
    expect(socket.onerror).toBeNull();
    // Closes as soon as the handshake completes.
    socket.onopen?.(new Event('open'));
    expect(socket.closes).toBe(1);
  });

  test('OPEN/CLOSING sockets close immediately, null is a no-op', () => {
    for (const readyState of [1, 2, 3]) {
      const socket = fakeSocket(readyState);
      closeSocketQuietly(socket);
      expect(socket.closes).toBe(1);
    }
    expect(() => closeSocketQuietly(null)).not.toThrow();
  });
});

describe('useFileWatch wiring', () => {
  const watch = structure('packages/client/src/lib/watch.ts');

  test('watcherExclude is read via ref, not an effect dep (no socket reopen)', () => {
    expect(watch.memberChains).toContain('watcherExcludeRef.current');
    expect(watch.identifierArrays).toContainEqual(['signedIn', 'queryClient', 'endpointEpoch']);
    expect(watch.identifierArrays.filter((deps) => deps.includes('watcherExclude'))).toEqual([]);
  });

  test('cleanup goes through closeSocketQuietly', () => {
    expect(watch.imports).toContain('@dockflow/lib/close-socket-quietly:closeSocketQuietly');
    expect(watch.callArgs).toContain('closeSocketQuietly(socket)');
  });

  test('backoff resets only after a stable open, via watchReconnectDelay', () => {
    expect(watch.imports).toContain('@/lib/watch-reconnect-delay:watchReconnectDelay');
    expect(watch.callArgs).toContain('watchReconnectDelay(attempts)');
    expect(watch.identifiers).toContain('STABLE_OPEN_MS');
  });
});

describe('dock error boundary', () => {
  test('both PinnedAppsHost mounts in App are wrapped compact', () => {
    const app = structure('packages/client/src/App.tsx');
    expect(app.jsxUsages.filter((usage) => usage.startsWith('PanelErrorBoundary'))).toEqual([
      'PanelErrorBoundary compact label="Dock"',
      'PanelErrorBoundary compact label="Dock"',
    ]);
  });
});

describe('TerminalPanel socket wiring', () => {
  const terminal = structure('plugins/terminal/components/TerminalPanel.tsx');

  test('connect is deferred a tick and cleanup closes quietly', () => {
    // StrictMode mount-unmount-remount must cancel before a socket
    // exists; a mid-handshake unmount must not log "closed before
    // the connection is established".
    expect(terminal.identifiers).toContain('connectTimer');
    expect(terminal.calls).toContain('setTimeout');
    expect(terminal.callArgs).toContain('clearTimeout(connectTimer)');
    expect(terminal.imports).toContain('@dockflow/lib/close-socket-quietly:closeSocketQuietly');
    expect(terminal.callArgs).toContain('closeSocketQuietly(socket)');
  });
});

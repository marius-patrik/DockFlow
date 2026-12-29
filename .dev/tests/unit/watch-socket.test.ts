import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { type ClosableSocket, closeSocketQuietly } from '@/lib/close-socket-quietly';
import { watchReconnectDelay } from '@/lib/watch-reconnect-delay';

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
  const source = readFileSync(
    new URL('../../../packages/client/src/lib/watch.ts', import.meta.url),
    'utf8',
  );

  test('watcherExclude is read via ref, not an effect dep (no socket reopen)', () => {
    expect(source).toContain('watcherExcludeRef.current');
    expect(source).toContain('[signedIn, queryClient, endpointEpoch]');
  });

  test('cleanup goes through closeSocketQuietly', () => {
    expect(source).toContain('closeSocketQuietly(socket)');
  });

  test('backoff resets only after a stable open, via watchReconnectDelay', () => {
    expect(source).toContain('watchReconnectDelay(attempts)');
    expect(source).toContain('STABLE_OPEN_MS');
  });
});

describe('dock error boundary', () => {
  test('both PinnedAppsHost mounts in App are wrapped compact', () => {
    const app = readFileSync(
      new URL('../../../packages/client/src/App.tsx', import.meta.url),
      'utf8',
    );
    const wraps = app.match(/<PanelErrorBoundary compact label="Dock">/g) ?? [];
    expect(wraps).toHaveLength(2);
  });
});

describe('TerminalPanel socket wiring', () => {
  const source = readFileSync(
    new URL('../../../packages/client/src/panels/TerminalPanel.tsx', import.meta.url),
    'utf8',
  );

  test('connect is deferred a tick and cleanup closes quietly', () => {
    // StrictMode mount-unmount-remount must cancel before a socket
    // exists; a mid-handshake unmount must not log "closed before
    // the connection is established".
    expect(source).toContain('const connectTimer = setTimeout(() => {');
    expect(source).toContain('clearTimeout(connectTimer)');
    expect(source).toContain('closeSocketQuietly(socket)');
    expect(source).not.toContain('socket.close()');
  });
});

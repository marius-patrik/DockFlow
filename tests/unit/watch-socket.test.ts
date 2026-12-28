import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { type ClosableWatchSocket, closeWatchSocket } from '@/lib/close-watch-socket';
import { watchReconnectDelay } from '@/lib/watch-reconnect-delay';

function fakeSocket(readyState: number) {
  const socket: ClosableWatchSocket & { closes: number } = {
    readyState,
    onopen: () => {},
    onmessage: () => {},
    onclose: () => {},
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

describe('closeWatchSocket', () => {
  test('CONNECTING socket is not closed immediately (no console spam)', () => {
    const socket = fakeSocket(0);
    closeWatchSocket(socket);
    expect(socket.closes).toBe(0);
    expect(socket.onmessage).toBeNull();
    expect(socket.onclose).toBeNull();
    // Closes as soon as the handshake completes.
    socket.onopen?.(new Event('open'));
    expect(socket.closes).toBe(1);
  });

  test('OPEN/CLOSING sockets close immediately, null is a no-op', () => {
    for (const readyState of [1, 2, 3]) {
      const socket = fakeSocket(readyState);
      closeWatchSocket(socket);
      expect(socket.closes).toBe(1);
    }
    expect(() => closeWatchSocket(null)).not.toThrow();
  });
});

describe('useFileWatch wiring', () => {
  const source = readFileSync(new URL('../../src/lib/watch.ts', import.meta.url), 'utf8');

  test('watcherExclude is read via ref, not an effect dep (no socket reopen)', () => {
    expect(source).toContain('watcherExcludeRef.current');
    expect(source).toContain('[signedIn, queryClient, endpointEpoch]');
  });

  test('no onerror double-close; cleanup goes through closeWatchSocket', () => {
    expect(source).not.toContain('.onerror');
    expect(source).toContain('closeWatchSocket(socket)');
  });

  test('backoff resets only after a stable open, via watchReconnectDelay', () => {
    expect(source).toContain('watchReconnectDelay(attempts)');
    expect(source).toContain('STABLE_OPEN_MS');
  });
});

describe('dock error boundary', () => {
  test('both PinnedAppsHost mounts in App are wrapped compact', () => {
    const app = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
    const wraps = app.match(/<PanelErrorBoundary compact label="Dock">/g) ?? [];
    expect(wraps).toHaveLength(2);
  });
});

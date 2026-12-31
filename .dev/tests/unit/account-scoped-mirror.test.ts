import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { setCurrentAccount as setLibCurrentAccount } from '@dockflow/lib/account-epoch';
import { removeScopedMirror } from '@dockflow/lib/account-mirror/remove-scoped-mirror';
import {
  fetchSchematicClipboard,
  stashSchematicClipboard,
} from '@dockflow/plugin-pcb/components/kicad/schematic-clipboard-store';
import { getCookieConsent } from '../../../packages/client/src/components/hairline/cookie-banner';
import { readScopedMirror } from '../../../packages/client/src/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '../../../packages/client/src/lib/account-mirror/write-scoped-mirror';
import { setCurrentAccount as setClientCurrentAccount } from '../../../packages/client/src/lib/set-current-account';

// Plugin extraction left two account-identity copies: client mirrors
// (read/write, cookie banner) read the client copy, lib/plugin
// mirrors (remove, KiCad clipboard) read the @dockflow/lib copy.
// Until they are unified into one module, sign-in must stamp both,
// exactly as the app shell has to.
function setCurrentAccount(userId: string | null): void {
  setClientCurrentAccount(userId);
  setLibCurrentAccount(userId);
}

/**
 * PLAN row 63: localStorage mirrors are scoped per account. A value
 * written under one account reads back under that account, is
 * invisible to another account and to anonymous, and removal only
 * clears the current account's copy. Pre-scoping legacy copies are
 * adopted by the first signed-in account, never by anonymous.
 */
describe('account-scoped mirror (rows 39/63)', () => {
  const store = new Map<string, string>();
  const globalRef = globalThis as Record<string, unknown>;
  let previous: unknown;

  beforeEach(() => {
    store.clear();
    previous = globalRef.localStorage;
    globalRef.localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    };
    setCurrentAccount(null);
  });

  afterEach(() => {
    globalRef.localStorage = previous;
    setCurrentAccount(null);
  });

  test('each account reads back exactly its own value', () => {
    setCurrentAccount('alice');
    writeScopedMirror('dockflow-diagram-mode', 'code');
    setCurrentAccount('bob');
    expect(readScopedMirror('dockflow-diagram-mode')).toBeNull();
    writeScopedMirror('dockflow-diagram-mode', 'visual');
    setCurrentAccount('alice');
    expect(readScopedMirror('dockflow-diagram-mode')).toBe('code');
    setCurrentAccount(null);
    expect(readScopedMirror('dockflow-diagram-mode')).toBeNull();
    expect([...store.keys()].sort()).toEqual([
      'dockflow-diagram-mode:alice',
      'dockflow-diagram-mode:bob',
    ]);
  });

  test('legacy copy is adopted by the first signed-in account, not anonymous', () => {
    store.set('dockflow-panel-tutorials-v1', '{"seen":true}');
    expect(readScopedMirror('dockflow-panel-tutorials-v1')).toBeNull();
    expect(store.get('dockflow-panel-tutorials-v1')).toBe('{"seen":true}');
    setCurrentAccount('alice');
    expect(readScopedMirror('dockflow-panel-tutorials-v1')).toBe('{"seen":true}');
    expect(store.has('dockflow-panel-tutorials-v1')).toBe(false);
    expect(store.get('dockflow-panel-tutorials-v1:alice')).toBe('{"seen":true}');
    setCurrentAccount('bob');
    expect(readScopedMirror('dockflow-panel-tutorials-v1')).toBeNull();
  });

  test('remove clears only the current account copy', () => {
    setCurrentAccount('alice');
    writeScopedMirror('dockflow-zen', '1');
    setCurrentAccount('bob');
    writeScopedMirror('dockflow-zen', '0');
    removeScopedMirror('dockflow-zen');
    expect(readScopedMirror('dockflow-zen')).toBeNull();
    setCurrentAccount('alice');
    expect(readScopedMirror('dockflow-zen')).toBe('1');
  });

  test('storage failure reports and falls back instead of throwing', () => {
    const warnings: unknown[][] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => warnings.push(args);
    globalRef.localStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    try {
      setCurrentAccount('alice');
      expect(readScopedMirror('dockflow-zen')).toBeNull();
      writeScopedMirror('dockflow-zen', '1');
      removeScopedMirror('dockflow-zen');
    } finally {
      console.warn = originalWarn;
    }
    expect(warnings.map((w) => String(w[0]))).toEqual([
      '[dockflow] read scoped mirror dockflow-zen',
      '[dockflow] write scoped mirror dockflow-zen',
      '[dockflow] remove scoped mirror dockflow-zen',
    ]);
  });
  test('anonymous copy is adopted by the first signed-in account', () => {
    writeScopedMirror('dockflow-setup-checklist', '{"dismissed":true}');
    expect([...store.keys()]).toEqual(['dockflow-setup-checklist:anonymous']);
    setCurrentAccount('alice');
    expect(readScopedMirror('dockflow-setup-checklist')).toBe('{"dismissed":true}');
    expect([...store.keys()]).toEqual(['dockflow-setup-checklist:alice']);
    setCurrentAccount('bob');
    expect(readScopedMirror('dockflow-setup-checklist')).toBeNull();
  });

  test('hairline storageKey props are scoped-mirror base keys', () => {
    setCurrentAccount('alice');
    writeScopedMirror(
      'cookie-consent',
      JSON.stringify({ choices: { necessary: true, analytics: true }, savedAt: 1 }),
    );
    expect(getCookieConsent()).toEqual({ necessary: true, analytics: true });
    setCurrentAccount('bob');
    expect(getCookieConsent()).toBeNull();
    setCurrentAccount(null);
    expect(getCookieConsent()).toBeNull();
    expect([...store.keys()]).toEqual(['cookie-consent:alice']);
  });

  test('kicad clipboard slot is scoped per server+account, legacy adopted', async () => {
    const payload = JSON.stringify({
      format: 'dockflow.kicad.schematic-clipboard',
      version: 1,
      origin: [0, 0],
      symbols: [],
      wires: [],
      labels: [],
      junctions: [{ uuid: 'j1', x: 1, y: 2 }],
      noConnects: [],
      symbolDefs: [],
    });
    const previousNavigator = globalRef.navigator;
    globalRef.navigator = {
      clipboard: {
        writeText: () => Promise.resolve(),
        readText: () => Promise.reject(new Error('refused')),
      },
    };
    try {
      // Legacy raw slot for alice is adopted into her scoped key.
      store.set('dockflow-kicad-clipboard-alice', payload);
      setCurrentAccount('alice');
      expect(await fetchSchematicClipboard('alice')).toBe(payload);
      expect([...store.keys()]).toEqual(['dockflow-kicad-clipboard-alice:alice']);
      setCurrentAccount('bob');
      expect(await fetchSchematicClipboard('bob')).toBeNull();
      stashSchematicClipboard('bob', payload);
      expect(store.get('dockflow-kicad-clipboard-bob:bob')).toBe(payload);
      setCurrentAccount('alice');
      expect(await fetchSchematicClipboard('alice')).toBe(payload);
    } finally {
      globalRef.navigator = previousNavigator;
    }
  });

  test('signed-in write and remove retire the legacy copy', () => {
    store.set('dockflow-zen', 'legacy');
    setCurrentAccount('alice');
    writeScopedMirror('dockflow-zen', '1');
    expect(store.has('dockflow-zen')).toBe(false);
    store.set('dockflow-zen', 'legacy-again');
    removeScopedMirror('dockflow-zen');
    expect(store.has('dockflow-zen')).toBe(false);
    expect(readScopedMirror('dockflow-zen')).toBeNull();
  });
});

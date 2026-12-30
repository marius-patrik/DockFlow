import { beforeEach, describe, expect, test } from 'bun:test';
import {
  BrowserEngineError,
  type BrowserTabState,
  browserPanelId,
  DEFAULT_BROWSER_CONFIG,
  forgetLocalBrowserTab,
  loadLocalBrowserSession,
  newBrowserTabId,
  recordLocalBrowserTab,
  saveLocalBrowserSession,
} from '../../../plugins/browser/functions/browser-engine';

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => store.set(key, value),
  removeItem: (key: string) => store.delete(key),
};

function tab(overrides: Partial<BrowserTabState> = {}): BrowserTabState {
  return {
    id: 'a',
    url: 'https://example.com',
    title: 'Ex',
    private: false,
    updatedAt: 1,
    ...overrides,
  };
}

beforeEach(() => store.clear());

describe('browser-engine barrel', () => {
  test('defaults and panel id', () => {
    expect(DEFAULT_BROWSER_CONFIG).toEqual({
      adBlock: true,
      allowLocalNetwork: false,
      pdfHandoff: true,
    });
    expect(browserPanelId('x1')).toBe('browser:x1');
    expect(newBrowserTabId()).toHaveLength(8);
  });

  test('error carries script, scope and cause name', () => {
    const error = new BrowserEngineError({
      scriptUrl: 'http://127.0.0.1/sw.js',
      scope: 'http://127.0.0.1/scramjet/',
      causeName: 'TypeError',
      cause: 'boom',
    });
    expect(error.name).toBe('BrowserEngineError');
    expect(error.message).toContain('TypeError: boom');
    expect(error.scriptUrl).toContain('/sw.js');
  });

  test('session round-trip excludes private and new-tab entries', () => {
    saveLocalBrowserSession([
      tab(),
      tab({ id: 'p', private: true }),
      tab({ id: 'n', url: 'about:newtab' }),
    ]);
    expect(loadLocalBrowserSession().map((entry) => entry.id)).toEqual(['a']);
  });

  test('record merges by id, forget removes', () => {
    recordLocalBrowserTab(tab());
    recordLocalBrowserTab(tab({ title: 'Renamed' }));
    recordLocalBrowserTab(tab({ id: 'b', url: 'https://example.org' }));
    expect(loadLocalBrowserSession().map((entry) => entry.title)).toEqual(['Renamed', 'Ex']);
    expect(forgetLocalBrowserTab('a').map((entry) => entry.id)).toEqual(['b']);
  });

  test('corrupt session storage loads empty', () => {
    store.set('dockflow-browser-session', '{not json');
    expect(loadLocalBrowserSession()).toEqual([]);
    store.set('dockflow-browser-session', '{"not":"array"}');
    expect(loadLocalBrowserSession()).toEqual([]);
  });
});
